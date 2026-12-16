# Arquitetura e fronteiras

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
