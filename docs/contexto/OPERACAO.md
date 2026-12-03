# Testes e implantação

1. `git status --short`, ler diff e não sobrescrever trabalho alheio.
2. Node24; `npm run check`; testes da área, depois `npm test`. CI executa build antes dos testes HTTP. Python: `python -m unittest discover -s tests -p '*test*.py'` (conferir padrão dos arquivos no workflow).
3. Build com `VITE_BASE_PATH=/voz-do-professor/ npm run build` (PowerShell: `$env:VITE_BASE_PATH='/voz-do-professor/'`). Testar assets e URLs da subpasta.
4. Bump package/lock/shared/releases. Commit limpo → build final (server/build-info.json identifica commit) → push e CI.
5. Alwaysdata: novo release privado em `/home/amerindia/apps/voz-do-professor/releases/`; dependências compatíveis podem ser hardlinks. Preservar ambiente compartilhado, limites, credencial e banco. Backup pré-migração consistente gerado pelo host HTTP.
6. `scripts/stamp-deploy.mjs` marca release; trocar symlink current atomicamente; reiniciar somente Node Voz do Professor (serviço1091094), não Ameríndia/PHP1088593. Plano Free sem upgrades.
7. Verificar `/api/versions` commit/buildId/statusdeployed/synchronized; assets/painel/API; login com MFA sem imprimir dados; conteúdo antigo/fila preservados; logs da rotina. Logout ao terminar.

Agendamento externo Alwaysdata36421 mantém saúde a cada15min; timers internos executam rotina. A infraestrutura é externa: não prometer100% disponibilidade.

Arquivos de transporte/QA no tmp são locais ignorados; não tomar scripts antigos como receita infalível: conferir release anterior e caminho absoluto antes de mutações. Nunca abrir banco ativo por SSH, nem apagar linhas para forçar publicação. Rollback de código exige avaliar migração aditiva e compatibilidade; não restaurar dados cegamente.

Testes essenciais: ai/experience (orçamento, ciclo), redesign (Meta/dedup/imagens), observatory (views/categorias/retry/cache), admin-web/admin-idle/totp, security-audit/hardening, statistics, schools. Teste produção deve evitar publicação artificial, view falsa ou cobranças não necessárias.
