# Portal 6 · issue #1

Base de retorno 155f5da (código de produção 0e2dff3), branch codex/portal-6. Antes de reverter, preservar externamente o estado novo, inclusive bancos, mídia e configuração privada. Não restaurar o banco antigo por cima de dados recentes.

## Sala de Aula e moderação

O servidor usa migrações aditivas em server/modules/participation.js. A chave MFA de 32 bytes deve continuar protegida e preservada com o procedimento de backup. A nova área de preferências tem criptografia autenticada no servidor por conta, com controle de versão para impedir sobrescrita concorrente. O servidor pode decifrá-la. A chave de moderação dos relatos continua separada. Não apagar o armazenamento anterior, que precisa da frase pessoal para importar localmente os itens antigos.

A lista de salvos usa relações internas por conta para contagens agregadas. Comentários têm limite de envio, triagem de texto e revisão prévia pelo proprietário. A triagem não substitui moderação. O acesso à gestão requer vínculo explícito do identificador da sala pelo administrador e continua exigindo o login administrativo com segundo fator. A opção de exibição é local ao dispositivo. A rota anterior permanece para acesso inicial e recuperação.

Hub, acervo e grafo saem da navegação e ficam desabilitados no servidor. Manter tabelas para recuperação. A migração não autoriza apagar arquivos.

## Instagram

A fila em server/modules/instagram.js suspende itens sem foto. O worker também rejeita renderização sem arquivo autorizado. instagram-free-images.js aceita somente fotografias ilustrativas CC0 verificadas no Commons, usa cache e temas educacionais alternativos, e tenta nova pesquisa após 15 minutos quando há erro de serviço. A política anterior já guardava distância de 60 posts e 30 dias. Reels exigem três fotos distintas, trilha e espaço em disco. Um por dia é teto, sem promessa de postagem diária. Nunca reenvie uma entrega ambígua.

## Interface

src/app.js seleciona a página e chama portal.js para a sessão, Trabalhos, discussão e moldura de gestão. dock.js recebe o contexto e interpreta perguntas, inclusive períodos e regiões. agent.js mantém turnos por assunto. O ditado usa o reconhecimento do navegador, mediante autorização, com revisão antes de enviar. A IA preserva o orçamento anterior. Login obrigatório para consultar, salvar, enviar relatos e comentar. O aviso de cadastro substitui o bloqueio de leitura.

stage.js mantém uma cena única, model3d.js e model-grid.json adaptam o HTML recebido. Quatro toques em menos de 2,6 segundos abrem #/bastidores. Em repouso alterna saltos e relógio. Ao consultar pensa, comemora ao encontrar oportunidades e reage a uma dificuldade. Respeita redução de movimento. orbits.js usa os pontos e a máscara de continentes fornecidos, créditos em Transparência. portal.css estiliza os modos de lista, navegação, painel e barra.

Testes focados em tests/portal6.test.js, tests/https-japonesa.test.js, tests/redesign.test.js e tests/experience.test.js. Validar com npm test e npm run build. Para a gestão, abrir Meu perfil no painel administrativo e confirmar o identificador do membro. Depois entrar novamente na sala. A moldura recebe apenas a página de autenticação e exige os fatores administrativos.
