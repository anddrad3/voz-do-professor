# Testes e implantação

Para a mudança de provedor, seguir [a verificação da HostGator](MIGRACAO-HOSTGATOR.md) antes de trocar o endereço ou retirar a origem.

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

## Produção em 16/12/2026

Release 20261216-jp17 (0e2dff3) ativado após ensaio isolado no Alwaysdata. As instruções de ativação das candidatas antigas estão aposentadas. Reiniciar somente 1091094 após apontar current para uma versão previamente validada. O serviço HTTP criou o snapshot em shared/backups/pre-jp17-20261216/public.sqlite antes das migrações. Não reaproveitar esse caminho para outra troca.

Na validação, /api/versions confirmou deployed e synchronized. O catálogo manteve 258 conteúdos e /api/academic retornou 9 itens. As cinco opções novas ficaram ativas. A gestão exigiu autenticação e passou em login MFA e logout. A rotina continua configurada às 08h de Brasília e o Instagram em modo API. Isso não confirma a próxima execução.

O ensaio em banco efêmero usou o SMTP da hospedagem para a própria caixa, com dois envios aceitos, registro, recuperação e login. Confirmar entrega em provedores externos com destinatário autorizado. Preservar MEMBER_MAIL_KEY em todas as atualizações. Ver [contas](CONTAS.md) e [restauração](../ROLLBACK.md).

A chave do MFA de membros tem cópia externa cifrada em pre-jp8-20261216 na pasta privada local. Abrir-frase-de-moderacao.cmd no diretório privado de moderação é para uso exclusivo do proprietário. O envelope cifrado já foi gerado e testado sem enviar sua frase ao servidor. Não o substituir ou recriar em uma retomada.
