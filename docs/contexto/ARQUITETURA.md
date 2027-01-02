# Arquitetura e fronteiras

## Conta e IA · diagnóstico da 6.7.8

Em produção o CGI Python do Plano M usa SQLite. O painel HTTPS independente em /painel existe desde 87c9b47. O vínculo posterior (221908f) exibia uma moldura na Sala. Havia exatamente um perfil associado, aquele cujo members.id correspondia a metadata com key owner-classroom-id na [cópia da fase 0](CONTA-E-IA.md). Identificadores pessoais ficam apenas nessa cópia privada. O vínculo só exibia a tela. A autorização administrativa exige admin_users, admin_factors e sessão voz_session, separada de voz_member.

O remetente de cadastro e recuperação é configurado por hosting/plan-m/credentials.py e mailer.py usa o sendmail local da HostGator. Os ensaios de entrega e o estado da validação por dispositivo estão em [Conta e IA](CONTA-E-IA.md).

## Separação na 6.8.0

O perfil deixa de consultar o vínculo e a API da sala não sinaliza propriedade. O metadado histórico permanece inerte para permitir retorno sem migração do banco. O caminho /painel e o atalho #/gestao usam a mesma página externa à sala. O CGI recusa a antiga moldura e as operações de vínculo. A política de enquadramento da gestão é DENY, com frame-ancestors 'none'. Somente o documento isolado da mascote mantém a própria permissão de moldura.

A entrada e o estado de autenticação precisam responder antes do login. A consulta de sessão sem cookie administrativo retorna usuário nulo. Operações privadas passam pelo controle de sessão em web.py ou delivery.py para mídia. A referência Node usa requireAdmin e cookies separados. Não vincular autorização ao nome da conta.

## Referência Node e componentes


- `server/index.js`: carrega ambiente privado; abre SQLite; cria Gemini, rotina diária, Instagram, backup cifrado, HTTP e ponte administrativa local. Timers são encerrados no shutdown.
- `server/app.js`: prefixo BASE_PATH, CSP/Helmet, arquivos estáticos permitidos, rotas públicas e admin. API não tem cache HTTP. Painel público exige HTTPS + TOTP provisionado.
- `server/db.js`: migrações idempotentes, WAL, timeout, índices e triggers de primeira publicação. `records.data` é JSON validado; revisions mantém curadoria.
- `server/domain.js`: esquemas Zod estritos, rascunho/revisão/publicação. Nunca salvar campos de visualização calculados como conteúdo.
- `server/security.js`, `modules/admin-auth.js`, `totp.js`, `admin-session.js`: senha scrypt, cookie HttpOnly, CSRF/origem, MFA e limite persistente de login. Leitura automática não renova inatividade (15 min padrão, 5/15/30/60 configuráveis, 8h absoluto).
- `modules/owner-profile.js`: avatar decodificado/recodificado via Sharp; nada de SVG arbitrário.
- `modules/settings.js`, `shared/features.js`: toggles, bloqueio também no backend.
- `modules/backup-crypto.js`, `encrypted-backup.js`: backup consistente cifrado X25519/HKDF/AES-GCM. Chave privada fora da hospedagem. Banco ativo não é E2EE.
- `modules/schools.js`: consulta somente leitura de base escolar SQLite separada, campos públicos mínimos; não é a tabela records.school antiga.
- `modules/imports.js`, `scripts/import-schools.py`, `extrair_escolas.py`: importação RFB, ativos, nomes fantasia antes da razão social; atenção a dados identificáveis.
- `modules/releases.js`, `requirements.js`: versão pública resumida sem GitHub; admin tem histórico completo e 66 requisitos.

Na estável 4.3.0 não há checkout, preços comerciais, cupons, pagamento público, contas de visitantes ou RLS nativo do SQLite. Autorização é feita nas rotas/queries. Segurança não é garantia de invulnerabilidade. Ver relatório de auditoria antes de ampliar superfícies.

## Caixa de relatos · 6.8.1

O perfil autenticado obtém apenas a chave pública via member/inbox-key. O navegador sela o relato com P-256, HKDF e AES-GCM vinculando conta, envio e chave. O servidor lê o original sob autorização administrativa. O cofre pessoal é independente. Não atribuir à caixa sigilo contra o servidor. A listagem não carrega o texto. A abertura registra em member_security_events o gestor, o envio, o instante e a ação. A aprovação exige duas conferências, usa o original e torna o texto público. Não enviar texto de volta no pedido de revisão.

### Guarda, recuperação e troca

No Plano M, moderation.provision prepara uma única vez o segredo fora do site em runtime/moderation-v2 com diretório 0700 e arquivo 0600. Não repetir em produção. A cópia de recuperação selada fica separada dos snapshots. Na referência local, fornecer VDP_MODERATION_KEY no ambiente privado do processo Node (PKCS8 em base64url). O primeiro uso fixa o identificador público em metadata e falha se restar algum envelope antigo. Não há alteração de esquema.

Antes de trocar a chave, parar envios e decisões, guardar banco e segredo cifrados separadamente, testar a restauração isolada e concluir a fila com a chave atual. Nunca substituir o arquivo com pendências. Somente com zero envelopes, preparar outro diretório privado com nova chave e cópia selada, validar a abertura sintética, substituir a configuração e atualizar a identificação pública em transação de manutenção com verificação do valor anterior. Revalidar antes de reabrir. Não há botão de rotação. Na recuperação restaurar a chave correspondente ao identificador do banco, sem alterar o identificador para contornar divergências. Ao retornar à 6.8.0 isolar a caixa e preservar todos os envios novos até reconciliá-los com o leitor compatível.

## Recuperação de conta · 6.8.3

O Plano M anuncia recoverySteps na sessão de professor. member-profile.js carrega member-recovery.js e reaproveita o medidor e o gerador de member-password.js. web.py encaminha os passos para recovery.py e recusa o pedido antigo de troca direta. mailer.py centraliza entrega local e cadastro. A caixa de moderação e a sessão de gestão não participam da troca de senha. Veja [proteção, limites e operação](CONTAS.md).
