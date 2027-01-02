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

## Fase 1 · publicada 6.8.0, 01/01/2027

Código 65d0b446adac. O atalho #/gestao aponta para /painel. A Sala não oferece acesso administrativo mesmo recebendo o sinalizador antigo. A política das mídias privadas e os controles de sessão são verificados no servidor. Sem alteração de esquema, de contas ou de chaves.

- 190 testes Node e 3 testes Python aprovados. O teste de timeout do Instagram falhou na virada do ano ao comparar a fila de hoje com uma publicação simulada no passado. O teste passou a usar uma só linha do tempo. Nenhuma publicação real foi tentada.
- Verificação do GitHub aprovada em main e codex/portal-6 para 65d0b44. O selftest do pacote com páginas passou em ambiente isolado, incluindo a recusa de sessão docente na gestão. Chrome local com toques simulados em 360 e 390 px validou o perfil e o envio cifrado com dados de teste.
- Pacote privado tmp/hostgator/vdp-680-65d0b44.zip, SHA-256 d861ab292deb5462a4de295f0bf0a5ea6de57945550ec4dca0831dd405b92b67. Compilação limpa na raiz. Esquema e arquivos fixos do instalador idênticos à 6.7.8. Descartar a candidatura de 6c6d3d6.
- Implantação confirmada às 12h47 de Brasília. Ver [testes e retorno](MIGRACAO-HOSTGATOR.md#versão-680). Matheus confirmou a entrada pelo painel em 01/01/2027.

## Fase 2 · preparação em 01/01/2027

O proprietário confirmou o login independente e aprovou a mudança de texto sobre cifragem, a nova coleta de aceite e a publicação após testes. A cópia cifrada conta-ia-f2-20270101 de 12h50 foi conferida por SHA-256, restaurada em memória e passou em integrity_check e foreign_key_check. Confirmado um envio aprovado, nenhum pendente e zero envelopes de moderação em todos os estados. O conteúdo aprovado não deve ser convertido nem recriado. Não há texto privado antigo para abrir com frase neste marco. Se essa condição mudar, parar e preservar os novos envios.

### Verificação da caixa

A cópia de recuperação da nova chave foi selada e restaurada em memória, com confirmação da identidade pública. Os testes de servidor exercitam relatos sintéticos, isolamento de sessão e aprovação do conteúdo original. Após o build para /, executar node scripts/test-nota-10.mjs e node scripts/test-moderation.mjs. O segundo testa o leitor em quatro larguras, os destaques, as duas conferências e o cancelamento. Desfazer interrompe o envio durante oito segundos. Depois da publicação uma cópia externa pode existir.

### Resultado da fase 2 · 6.8.1

Em 01/01/2027 a cópia final também confirmou zero pendências e nenhum envelope legado. Não havia texto cifrado a converter. Na gestão autenticada a fila abriu diretamente. Correção da primeira leitura do painel: o link do único aprovado apareceu, mas ao terminar a navegação o servidor devolveu conteúdo indisponível. Os snapshots das fases 0 e 2 já continham uma aprovação sem registro associado em records, sem revisão e sem envelope. Não se pode deduzir a causa dessa ausência. Nenhum texto foi recriado ou publicado. Total antes e depois de três contas e um envio aprovado. Nenhum relato real moderado como teste. Conferidos Termos e Transparência em produção. As operações de abrir texto privado e decidir foram exercitadas apenas em dados de teste. O realce aponta possíveis identificadores e exige revisão humana.

Passaram 190 testes de Node, três de Python, verificação de sintaxe, build na raiz, os testes de navegador de Nota 10 e do leitor em Chrome com dimensões simuladas. O primeiro ensaio no Linux detectou que o teste de configuração não previa inboxPath. A correção exigiu o caminho privado exato. O segundo ensaio passou na HostGator e nas duas branches no GitHub Actions. [Instalação](MIGRACAO-HOSTGATOR.md). Não houve teste em aparelho físico.

## Fase 3 · 6.8.3

Ensaio inicial em 01/01/2027, pacote exato d50f47c58477 com SQLite em memória e entrega simulada. Os dois pedidos isolados por nome ou e-mail retornaram 400. A causa era a exigência simultânea dos dois campos e a existência de somente uma assinatura conjunta no banco. Com ambos o código valia 10 minutos, a senha foi trocada, as duas sessões caíram, a repetição foi recusada e a senha antiga deixou de funcionar. Não havia aviso de alteração nem conferência do segundo fator durante a troca. Não foi diagnosticada falha de entrega real com esse teste.

Matheus aprovou a redação sobre e-mail e a publicação após testes. A versão 2027-01-01.2 exige novo aceite. A rota #/perfil/senha usa [recuperação do Plano M](CONTAS.md) e os quatro passos do protótipo. Sem fator ativo, não se exige um código que a pessoa nunca configurou. Não fazer limpeza por causa dessa exceção. A emissão dos oito códigos faz parte da fase 4. A versão local Express permanece referência e usa o formulário anterior, sem anunciar recoverySteps. Testar a versão de produção com o pacote CGI.

Validações locais em dados sintéticos com selftest do pacote e node scripts/test-recovery.mjs após o build para /. A interface usa respostas simuladas e Chrome em 390, 768, 1366 e 1920 px. O CGI testa expiração, reenvio, reuso, limites, sessão, cofre pessoal separado, autenticação e aviso simulado. O percurso completo do portal ainda precisa de validação no computador e em celular físico. Não declarar a etapa homologada nem iniciar a limpeza de contas.

### Entrega na 6.8.4

Em 01/01/2027, a mensagem de cadastro da 6.8.3 caiu em spam no Gmail. O endereço de retorno usava o domínio da máquina da HostGator, com SPF ausente e DKIM aprovado. O domínio do Voz já possuía SPF. A 6.8.4 passa ao sendmail um remetente de envelope fixo e validado, igual ao endereço do cabeçalho From. Mantém texto simples e inclui instruções sobre o uso do código. Ver hosting/plan-m/mailer.py e credentials_test.py.

Foram ensaiados três pedidos reais de entrega com o ZIP conferido na HostGator. A rotina de recuperação usou cadastros temporários em SQLite na memória, descartados na saída. Nenhum código é válido no banco de produção. Os horários abaixo são de Brasília. O Gmail institucional e o Gmail comum usam infraestrutura do Google. A titularidade do Gmail usado pelo conector não foi confirmada. Os tempos nessa caixa são apenas observações de transporte e não validam a caixa pessoal do responsável.

| Destino e fluxo | Envio | Pasta | Evidência |
| --- | --- | --- | --- |
| Gmail do conector, recuperação | 22h47min50s | Entrada | Último Received às 22h48min54s, 64 s. SPF e DKIM aprovados. |
| Outlook, recuperação | 22h47min51s | Lixo eletrônico | Último Received às 22h48min56s, 65 s. SPF, DKIM e autenticação composta aprovados. SCL 5, BCL 0. |
| UNESP, recuperação pelo identificador | 22h47min53s | Entrada | A ficha do Gmail informa 64 s até a entrega. Último Received às 22h48min58s, 65 s desde o pedido. SPF e DKIM aprovados. |
| Gmail do conector, cadastro na API publicada | 22h51min56s | Entrada | Último Received às 22h53min01s, 65 s. SPF e DKIM aprovados. Cadastro não concluído. |

Não houve alteração de senha real nem de filtros das caixas. O teste mede entrega e não prova a conclusão das quatro etapas em produção. No Outlook, o menu contextual da linha, em Exibir → Exibir origem da mensagem, confirmou dmarc=bestguesspass, compauth=pass e reason=109. A [Microsoft](https://learn.microsoft.com/en-gb/defender-office-365/message-headers-eop-mdo) interpreta esse código como domínio sem registro DMARC que passaria na verificação. [SCL 5](https://learn.microsoft.com/en-us/defender-office-365/anti-spam-spam-confidence-level-scl-about) indica classificação como spam. Os cabeçalhos não permitem atribuir a causa a uma regra específica. Não marcar a mensagem como segura para simular melhora da entrega. O reteste a seguir substitui a pendência de DNS.

### DMARC e nova entrega no Outlook · 01/01/2027

O proprietário autorizou a criação gratuita do TXT. Antes, os dois servidores autoritativos retornavam NXDOMAIN para esse nome. No cPanel, o caminho usado foi Editor de zona DNS → vozdoprofessor.com.br → Gerenciar → Adicionar registro. Tipo TXT, nome `_dmarc.vozdoprofessor.com.br.`, TTL 3600, texto `v=DMARC1; p=none` → Salvar alteração. Não houve alteração de MX, SPF ou DKIM. Sem destinatários de relatórios e sem pedido de quarentena ou rejeição.

- Conferido um único valor em ns138 e ns139 da HostGator e nos resolvedores 1.1.1.1, 8.8.8.8 e 9.9.9.9. Não repetir a inclusão. Para reverter com autorização, conferir e preservar a zona atual, remover apenas esse TXT se ainda for idêntico e confirmar o resultado após o TTL.
- Recuperação isolada via pacote 6.8.4 às 23h00min17s de Brasília. Outlook recebeu às 23h01min22s, em 65 s. SPF, DKIM, DMARC e autenticação composta passaram (reason=100). A mensagem continuou no lixo eletrônico (SCL 5, BCL 0). A autenticação mudou, a pasta de entrega permaneceu a mesma. Sem filtros locais ou remetentes seguros artificiais. Verificar a classificação com a hospedagem se persistir, sem anexar credenciais ou códigos.

### Verificação de 02/01/2027 · site publicado 6.8.4

No computador, o responsável confirmou o endereço exato. O código de cadastro chegou na caixa de entrada. O cadastro reconheceu a conta existente após a verificação e orientou a recuperar a senha. Nenhuma conta duplicada foi criada. O pedido pelo e-mail na página de recuperação foi aceito. O reenvio ficou disponível após 60 s e a mensagem apareceu na caixa de entrada na verificação em cerca de 66 s. O responsável concluiu a troca. Conferidos o perfil autenticado e o aviso “Senha alterada” na entrada. A medição de 66 s é por observação da caixa, não por diferença de cabeçalhos. Nenhuma conta removida.

| Cenário | Evidência disponível | Limite |
| --- | --- | --- |
| E-mail e identificador | E-mail na produção e os dois caminhos no CGI isolado | Falta conferir identificador na conta real após a troca |
| Conta inexistente e tempo | A mesma mensagem e o mesmo tempo mínimo programado no CGI isolado | Não mede a latência de rede pública |
| Reenvio, expiração, código errado ou repetido, limites | CGI isolado e Chrome com respostas simuladas | Sem tentativas repetidas contra contas de produção |
| Autenticador e código alternativo | CGI isolado testa aceite, recusa e consumo único de código sintético | A emissão de oito códigos no portal é da fase 4 |
| Sessões e senha | Dois clientes autenticados antes da troca receberam 401 depois. Login rejeitou a senha antiga e aceitou a nova com o segundo fator | Ensaio em SQLite descartável, sem acessar as senhas reais |
| Salvos e cofre | Recuperados o estado da sala, o favorito e o item cifrado. A chave foi reaberta com a frase original | Dados sintéticos. Não lemos itens da conta pessoal |
| Dispositivos | Computador confirmado pelo responsável. Chrome em quatro larguras com simulação local | Falta celular físico |

Repetir com `node hosting/plan-m/package.mjs`, `python -I tmp/hostgator/portal-check.zip selftest` e, após build para a raiz, `node scripts/test-recovery.mjs`. Os testes extras alteram somente as verificações do pacote. A versão pública segue em 6.8.4. A homologação da fase 3 permanece parcial.

### Ensaio integrado com o pacote arquivado em 02/01

O script `scripts/recovery/browser-684.py` verifica o hash do ZIP local antes de carregar o código. Executar com Python em modo -I, dependências do Plano M, Playwright Python 1.66.1 em ambiente temporário e Chrome via CHROME_PATH. Não publicar o ZIP. O navegador usa os arquivos do pacote e chama o dispatcher do CGI com SQLite em memória. O transporte de e-mail, o destinatário e a identidade da moderação são locais e sintéticos. Requisições externas são bloqueadas.

Passaram oito combinações de tema claro ou escuro e 390, 768, 1366 ou 1920 px. O percurso inclui cadastro, sessão, recuperação, aviso e novo login. Em 390 px inclui expiração e código alternativo preparado no banco de teste. Em 768 px, conta sem segundo fator. Em 1366 px, limite de tentativas. Em 1366 e 1920 px, autenticador. A versão 6.8.4 exibe espera de 15 minutos mas aceita reenvio após o intervalo de um minuto. O ensaio preserva o comportamento da versão arquivada como referência.

O site informou 0f9d5fcb2d14. Conferidos por SHA-256 46 recursos públicos do pacote, incluindo painel, JS, CSS e JSON. A página inicial corresponde ao modelo após excluir a leitura renderizada e os dados iniciais inseridos pelo CGI, normalizando as linhas em branco. A comparação não verifica arquivos privados na hospedagem.

### Correção do intervalo de recuperação · publicada na 6.8.5

Cinco erros consecutivos na etapa de e-mail ou do segundo fator interrompem aquele fluxo. O CGI retém apenas o resumo do ticket, o estágio, a contagem e o vencimento por 15 minutos, sem o código nem o endereço do desafio. A senha normal e a gestão continuam disponíveis. O limite se aplica à conta, seja qual for o identificador usado. A resposta de um pedido novo continua genérica. Ao receber o limite durante a conferência do código, a tela descarta a entrada e conta o tempo até permitir recomeçar. O bloqueio do servidor persiste se a página for fechada. O contador da tela é local.

Para o ensaio, execute o build de raiz, gere `tmp/hostgator/root-portal` conforme [Migração](MIGRACAO-HOSTGATOR.md), use `node hosting/plan-m/package.mjs --site` e rode `python -I scripts/recovery/browser-684.py --candidate` apenas sobre o pacote recém-gerado e confiável. Sem argumento, o script exige o SHA-256 da versão anterior. Passaram os oito percursos desktop e toque em Chrome com relógio de teste. O selftest valida também o bloqueio por ambos os identificadores e a liberação no vencimento. O ensaio não substitui o aparelho físico. Sem alteração de esquema, credenciais, termos, cadastro ou política do painel.

A instalação de 02/01/2027 às 04h09 de Brasília foi conferida no [servidor](MIGRACAO-HOSTGATOR.md#685). A entrada da recuperação abriu em quatro larguras na publicação, sem envio de formulários ou novos códigos. A senha real foi trocada no computador antes dessa correção. Falta completar a matriz pública e o teste físico antes de homologar a fase e exigir o segundo fator nos novos cadastros.

### Protocolo para encerrar a fase 3

A conexão de correio e a conta do navegador podem ter titulares diferentes. Usar apenas o destinatário exato indicado pelo responsável. Não criar aliases, não inferir o destino pelo conector e não registrar o endereço em documentação, logs ou scripts. Interromper diante de divergência. Usar o portal para digitar os códigos. Se o e-mail já estiver cadastrado, não alterar a senha dessa conta durante o teste.

Em 01/01, a abertura do fluxo publicado pelo link da página de login passou no Chrome em 390, 768, 1366 e 1920 px, sem enviar formulários. Na simulação local, scripts/test-recovery.mjs também confere a troca do ticket, a correção do código do autenticador, o reenvio após erro, a limpeza do formulário e a distinção entre senha trocada e aviso de troca não enviado. Esses resultados não substituem o teste em aparelho físico.

1. Reservar contas de teste do responsável em Gmail, Outlook e provedor institucional, sem usar credenciais pessoais de terceiros. Cronometrar da solicitação até a chegada. Verificar spam e Promoções, cabeçalhos de autenticação e aviso de troca. Não colocar endereços, senhas ou códigos em logs. No celular físico e no computador testar os passos da matriz original. Não usar o painel administrativo para redefinir credenciais de teste.
2. Antes da alteração de 01/01 o DNS público tinha MX, SPF e DKIM no seletor default. A consulta a _dmarc retornou NXDOMAIN. Isso não identifica por si só a causa de uma falha de entrega. O registro passou a existir conforme a seção acima. Para diagnosticar, no cPanel abrir Entregabilidade de e-mail, selecionar vozdoprofessor.com.br e conferir os registros sugeridos. Comparar com uma mensagem real recebida. Consultar a [orientação de entrega da HostGator](https://suporte.hostgator.com.br/hc/pt-br/articles/30819749206547).
3. Se for necessário corrigir um TXT após a verificação, salvar o valor anterior, abrir Editor de Zona DNS → Gerenciar no domínio, filtrar TXT e editar apenas a entrada confirmada. Se ausente, usar Adicionar Registro, selecionar TXT, informar nome e conteúdo validados, salvar e conferir em DNS público. Não duplicar SPF, não mexer em MX e não impor bloqueio DMARC sem verificar remetentes. [Instruções da HostGator](https://suporte.hostgator.com.br/hc/pt-br/articles/30813120385427).

## Sequência

1. Separar a gestão e aguardar confirmação de acesso do proprietário.
2. Migrar a caixa cifrada antes de retirar o desbloqueio antigo. O único envio foi aprovado, sem envelope remanescente. Recontar envelopes antes da migração.
3. Verificar recuperação por e-mail. Depois implementar o cadastro com autenticador.
4. Somente após essas verificações, recontar e solicitar confirmação específica antes de qualquer limpeza.
5. Depois vêm a IA por pílulas, a navegação, o acabamento e a validação final.

Referência técnica em [Arquitetura](ARQUITETURA.md). Protótipo e dados ilustrativos não integram a produção.

## Fase 4 · cadastro com autenticador

Em 02/01/2027 Matheus confirmou recuperação no celular físico pelo identificador e aprovou o aviso dos Termos 2027-01-02.1 e a publicação após os testes. O Outlook continuou colocando o e-mail no spam. Sem autorização para apagar perfis.

O CGI do Plano M usa onboarding.py e /api/member/setup/*. O cadastro em cinco passos fica vinculado a cookie HttpOnly por até 24 h. A validade é verificada a cada operação e a rotina diária elimina registros vencidos. A conta nasce na mesma transação que consome o primeiro TOTP. Contas antigas sem fator precisam da senha e de confirmação por e-mail antes da ativação. Quando só existe a assinatura do endereço, primeiro recuperar a senha usando o e-mail completo. Gestão permanece independente.

SQLite mantém o esquema. Em metadata, join-v4 guarda o cadastro temporário, trust-v4 os aparelhos e loss-v4 a espera de 72 h. Códigos alternativos de uso único em recovery-codes-v2. Senha redefinida, bloqueio ou troca encerram sessões e revogam aparelhos. A troca por perda exige nova prova de e-mail após a espera, expira em sete dias e nunca desativa a chave vigente antes da confirmação da nova. O link de cancelamento requer ação explícita. Preservar chaves anteriores. Antes de eventual retorno, invalidar sessões e estados temporários e considerar que o CGI antigo permite cadastro sem fator.

### Validação da 6.9.0

Testes locais de sintaxe, build na raiz, 190 casos Node, três Python, auditoria das dependências de produção, Nota 10 e moderação passaram. O selftest do pacote rodou localmente e no Linux da HostGator. Inclui conta anterior sem autenticador, códigos já usados, expiração do cadastro, isolamento de sessões, cancelamento e limite das 72 horas com relógio simulado. A resposta CGI com dois cookies também é conferida.

Chrome com o pacote de produção em SQLite descartável, nos temas claro e escuro, em 390, 768, 1366 e 1920 px. Testados retomada do cadastro, QR local, códigos, recuperação, entrada, aparelho confiável, remoção e troca de fator. Em 390 px também foi exercitado o link de cancelamento. O transporte de e-mail foi simulado. No domínio público, apenas telas e verificações sem envio. O salto para um autenticador instalado no celular e a entrega real do aviso de troca não foram medidos. [Registro da implantação](MIGRACAO-HOSTGATOR.md#690).

## Fase 5 · inventário prévio

Em 02/01/2027 o inventário foi realizado na 6.9.0, sem exclusões. A fase está pausada para decisão explícita sobre perfis, aviso prévio, destino dos relatos e data de descarte da cópia cifrada. O resumo da consulta fica em tmp/hostgator/fase5-20270102.md, fora do Git. Não incluir nomes de conta, e-mails, chaves ou itens pessoais na documentação.

- Validar com python -I scripts/recovery/test-preflight.py sobre o esquema do pacote local. A rotina scripts/recovery/preflight-members.py é exclusiva do servidor HTTP e fica fora da raiz pública. Conferir hashes da rotina e do pacote. A conexão de origem é somente leitura, com cópia em RAM, verificação de integridade e verificação de referências. Não há modo de exclusão.
- Em groups, cada conjunto traz o total de contas, as com login em 30 dias, as com registros da Sala ou participação e as com troca de senha nas últimas 24 horas. São indícios. Um nome de teste ou um vínculo antigo não comprova identidade. Login considera eventos distintos por conta e exclui sessões vencidas como evidência independente. A quantidade em classroom_saves não representa o conteúdo completo da Sala cifrada.
- Recontar antes de qualquer execução. Se houver mudança de escopo, interromper e apresentar os números novos. Preservar o crescimento editorial desde a fase 0. Conferir totais imediatamente antes e depois da intervenção com gravações controladas. A gestão tem autenticação independente. O vínculo histórico não é autorização de gestão.
- A chave estrangeira de member_submissions apaga em cascata. Definir previamente como preservar a informação autorizada sem referência ao titular. Não recriar conteúdo inexistente. Preservar registros de auditoria sem identificação direta e revisar referências dentro de eventos estruturados.
- Após autorização, combinar descarte em até 30 dias, refazer e verificar a cópia cifrada, revisar arquivos e testar a operação em ambiente isolado. Nenhum aviso foi enviado.

### Decisão de 02/01/2027

Matheus autorizou a exclusão exclusiva das três contas inventariadas, a preservação anônima da aprovação e o descarte da cópia de fase 5 em 30/01/2027. Preservar gestão, seu autenticador e as demais funções. Nenhum aviso solicitado. Não iniciar a fase 6 sem novo pedido.

Na versão 6.9.1 a gestão consulta a aprovação sem vínculo em metadata, chave anonymous-approval-v1. A listagem é privada, preserva o mês e informa a ausência anterior do texto. O cadastro novo não herda o registro. A rotina de backup tem verificação de validade independente da rotação diária. Ela só descarta o envelope especial na data de Brasília ou na primeira execução posterior, se o recibo de integridade corresponder. Conferir o resultado na data prevista.
