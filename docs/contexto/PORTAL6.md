# Portal 6 · issue #1

Base de retorno 155f5da (código de produção 0e2dff3), branch codex/portal-6. Antes de reverter, preservar externamente o estado novo, inclusive bancos, mídia e configuração privada. Não restaurar o banco antigo por cima de dados recentes.

## Sala de Aula e moderação

O servidor usa migrações aditivas em server/modules/participation.js. A chave MFA de 32 bytes deve continuar protegida e preservada com o procedimento de backup. A nova área de preferências tem criptografia autenticada no servidor por conta, com controle de versão para impedir sobrescrita concorrente. O servidor pode decifrá-la. A chave de moderação dos relatos continua separada. Não apagar o armazenamento anterior, que precisa da frase pessoal para importar localmente os itens antigos.

A lista de salvos usa relações internas por conta para contagens agregadas. Comentários têm limite de envio, triagem de texto e revisão prévia pelo proprietário. A triagem não substitui moderação. O acesso à gestão requer vínculo explícito do identificador da sala pelo administrador e continua exigindo o login administrativo com segundo fator. A opção de exibição é local ao dispositivo. A rota anterior permanece para acesso inicial e recuperação.

Hub, acervo e grafo saem da navegação e ficam desabilitados no servidor. Manter tabelas para recuperação. A migração não autoriza apagar arquivos.
