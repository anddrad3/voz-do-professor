# Arquitetura e fronteiras

## Conta e IA · diagnóstico da 6.7.8

Em produção o CGI Python do Plano M usa SQLite. O painel HTTPS independente em /painel existe desde 87c9b47. O vínculo posterior (221908f) exibia uma moldura na Sala. Havia exatamente um perfil associado, aquele cujo members.id correspondia a metadata com key owner-classroom-id na [cópia da fase 0](CONTA-E-IA.md). Identificadores pessoais ficam apenas nessa cópia privada. O vínculo só exibia a tela. A autorização administrativa exige admin_users, admin_factors e sessão voz_session, separada de voz_member.

A chave privada da caixa está dentro do envelope protegido em metadata, key owner-inbox-key. O navegador da gestão precisa da frase para abri-lo. A frase não é a senha da gestão. O remetente de cadastro e recuperação é configurado por hosting/plan-m/credentials.py e mailer.py usa o sendmail local da HostGator. A confirmação de entrega do fluxo de recuperação segue pendente.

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
