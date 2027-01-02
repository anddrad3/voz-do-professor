# Migração do Voz do Professor para a HostGator

## Destino autorizado · Plano M e Render Free

Sem VPS, adicionais, cartão no Render, disco pago ou aumento de orçamento. O serviço isolado usa `hosting/render/blueprint.yaml` e o Dockerfile da pasta. O plano é Free com deploy manual. Não copiar o ambiente da origem para o Render. Configurar somente REEL_VERIFY_KEY (chave pública Ed25519 de 32 bytes em hexadecimal) e o arquivo secreto de texto reel-music.b64 (base64 do trecho autorizado de 25 s em MP3 112 kb/s, abaixo de 500 KiB em base64). O áudio não vai ao Git. Documentação de [limites](https://render.com/docs/free) e [arquivos secretos](https://render.com/docs/configure-environment-variables).

O cliente `hosting/plan-m/reels.py` aceita apenas a seleção previamente autorizada, envia três JPEGs diferentes e campos editoriais por HTTPS com assinatura e prazo curto. Sem URL de entrada, dados de conta, token da Meta, credencial do Gemini ou acesso ao banco. O serviço devolve um endereço temporário opaco com suporte a Range, por até duas horas. O armazenamento é efêmero e pode desaparecer antes disso. Se a mídia faltar antes de criar o contêiner, gerar novamente. Se a Meta já recebeu uma tentativa, reconciliar o ID e o estado da fila antes de prosseguir. Nunca reenviar por timeout. Não usar pings para impedir a suspensão do plano gratuito.

Teste local `node --test tests/render-free.test.js`. Defina VDP_TEST_FFMPEG e VDP_TEST_AUDIO para exercitar o encoder real. Passou com o trecho autorizado e JPEGs de teste. No diretório privado do Plano M, execute `python3 -I arquivo.zip render-key` para obter somente a chave pública. A chave privada permanece em renderer-private/issuer.key (0600), fora da raiz pública. Não substituir ao atualizar o pacote. O comando `python3 -I arquivo.zip render-test https://NOME.onrender.com` verifica saúde, assinatura obrigatória, três JPEGs sintéticos, idempotência e leitura parcial MP4 sem enviar à Meta. Falta testar a fila, URL de mídia na Meta e a preservação das prévias históricas. Não ativar a rotina em paralelo à origem.

### Ensaio entre provedores em 27/12/2026

Serviço Free [voz-professor-reels](https://voz-professor-reels.onrender.com/health), deploy manual de `33c6cc4`. A primeira tentativa excedeu o limite de 500 KiB por arquivo na construção do Docker. A trilha compactada de 468.172 caracteres foi aceita. O cPanel verificou o SHA-256 do pacote privado e o cliente testou saúde e recusa de requisição sem assinatura. O Render compôs um vídeo de teste em 26,7 segundos. Uma repetição retornou o mesmo endereço e a leitura parcial confirmou HTTP 206 e a assinatura de arquivo MP4. Sem publicação nem transferência da fila. Guardar a chave do emissor apenas no destino e na cópia de segurança privada cifrada. Renovação de instância descarta o cache.

## Preparação em 26/12/2026

O serviço ativo continua no Alwaysdata, v6.3.4, commit `31153a5`. Esta etapa não muda a produção. Confirmar plano, domínio, acesso e recursos antes de implantar. Ameríndia é independente e deve permanecer intacto.

### Atualização de 27/12 · testes HTTPS no Plano M

O domínio próprio ainda aparecia em propagação e sem associação ao plano. O IP público diferia do IP da hospedagem. O teste foi pelo endereço temporário do cPanel, sem alterar DNS, raiz do site, servidor de origem ou dados reais. Confirmar antes da virada o vínculo, o certificado e os registros de e-mail.

O ZIP privado agora inclui um adaptador CGI por requisição (`web.py`), contas por e-mail (`mailer.py`), sala e relatos (`classroom.py`). Não expor o ZIP, banco, settings.json ou mfa.key. O parâmetro `cgi` usa o diretório privado do próprio pacote. O código ainda não é a implantação de produção.

- Rodar `node hosting/plan-m/package.mjs` e `python tmp/hostgator/portal-check.zip selftest` com cryptography. Tabelas e contas de teste temporárias. Verificações locais e no terminal do destino com SMTP simulado, código de uso único, recuperação, revogação de sessões, MFA, tentativas repetidas, isolamento entre usuários, concorrência da sala e relatos. A cifra da sala mantém a disposição IV, tag e conteúdo da versão Node.
- No diretório privado de migração do cPanel, conferir SHA-256 e executar `python3 -I arquivo.zip probe HOST_TEMPORARIO`. Cria somente um CGI protegido com prazo de 180 segundos, segredo aleatório por ensaio e SQLite sintético. Remove ao sair. Ensaio 01 reprovou ao substituir o cookie da sessão por outro do provedor. Ensaio 02 selecionou o cookie correto e verificou atributos. Passaram saúde e catálogo, login, leitura da sala, bloqueio sem CSRF (403), atividade válida, logout e negação após saída (401). Conferido zero CGI residual. O ensaio não testa o domínio final nem usuários reais.
- Faltam a implantação estática e regras Apache, paridade dos módulos editoriais, gestão e automações, envio SMTP real, fila com Render, validação da migração definitiva e restauração. Não executar o plano de retirada com estas pendências.

### Radar

O adaptador `hosting/plan-m/radar.py` abre `schools.sqlite` em modo somente leitura fora da raiz pública. Filtros e marcadores usam parâmetros validados e limitam a 24 fichas por página e 4.000 pontos por janela. Rodar `node hosting/plan-m/check-radar.mjs data/schools-20261211-geo-v2.sqlite` com a base privada e as dependências Python. Oito respostas completas idênticas ao módulo Node em 27/12, incluindo Franca, páginas 1 e 2, uma ficha, municípios, metadados, estado, país e mapa. Conferir a versão e o hash da base no corte final. Falta conferir a consulta externa de CEP, as rotas no domínio definitivo e a tela com dados reais.

### Estatísticas

`reports.py` lê o esquema atual sem migração e projeta publicações, temas, distribuição, consultas agregadas a partir de cinco ocorrências, origens, visualizações e métricas da Meta. Não exporta endereços privados de mídia. Histórico ausente não vira zero. O ensaio local em memória sobre a cópia preliminar cifrada conseguiu montar o relatório de 12 meses. Os testes com dados sintéticos cobrem corte de privacidade, filtros de período, leituras, exclusão de campos privados e métricas ausentes. Ainda comparar contagens exatas da cópia final por período e estado, incluindo a saída PDF e os relatórios do painel. Não há disparo do Gemini pelo módulo.

A cópia periódica cifrada aberta em memória passou em `integrity_check` e `foreign_key_check`. O fator do proprietário existe. A frase protegida no Windows abriu a chave de moderação da cópia sem ler relatos. A aplicação, a configuração privada, os arquivos de mídia, o Radar e as ferramentas foram copiados em partes cifradas e verificados fora do Git. Essa cópia é preliminar. Com a origem ativa, ela não representa o estado final.

## Compatibilidade do Plano M

O Portal do Cliente mostra o Plano M compartilhado e nenhum VPS. Não há autorização para novos gastos. A [tabela da HostGator](https://suporte.hostgator.com.br/hc/pt-br/articles/30811116692115-Quais-s%C3%A3o-as-compatibilidades-da-HostGator) não oferece servidor Node.js nesse plano. A opção Passenger no cPanel não comprova suporte a Node 24. O [intervalo mínimo do cron](https://suporte.hostgator.com.br/hc/pt-br/articles/30814729836435-Como-funciona-um-trabalho-cron) é 15 minutos. Não executar serviços persistentes no plano compartilhado.

Na versão de teste para o domínio próprio, usar a origem HTTPS sem subpasta em `PUBLIC_ORIGIN` e `ADMIN_ORIGIN`, `BASE_PATH` vazio e `VITE_BASE_PATH=/`. Gerar o guia com a mesma origem. O relatório estatístico usa a origem do navegador e a base da compilação. Conferir separadamente a fila anterior e os links já publicados.

O adaptador opcional de envio usa `MEMBER_MAIL_PROVIDER=hostgator`, `MEMBER_MAIL_FROM` de uma conta cPanel, `MEMBER_MAIL_SMTP_HOST` do servidor brasileiro do plano e `MEMBER_MAIL_SMTP_PASSWORD` exclusiva dessa caixa, TLS na porta 465. Preservar a chave de associação de e-mails. A validação local da configuração não comprova entrega. Não reutilizar senhas de outros serviços.

## Plano M · adaptação em desenvolvimento

Em 26/12 o terminal autenticado do cPanel executou PHP 8.3.38, Python 3.9.25 e SQLite 3.34.1 com JSON. Python oferece scrypt e cryptography. Não há Node ou FFmpeg no PATH. O [plano compartilhado](https://www.hostgator.com.br/termos-de-servico) restringe serviços autônomos, scripts de proxy e armazenamento de áudio/vídeo. Evitar dependência do endereço antigo. Resolver a geração e entrega dos Reels antes da baixa da origem, sem contratar serviços.

O protótipo em `hosting/plan-m` usa a estrutura original do banco. Gere com `node hosting/plan-m/package.mjs` após instalar os pacotes do projeto. O ZIP privado em `tmp/hostgator` inclui código, regras e esquema extraído de banco vazio. Em Python com cryptography, execute `python tmp/hostgator/portal-check.zip selftest`. É um programa de teste, sem servidor ou rotina de envio.

- Passaram localmente e pelo terminal da HostGator os testes isolados de senha, segundo fator administrativo e de membro, rejeição de repetição, inatividade, catálogo, tráfego, leituras e alteração de cópia. Banco temporário com dados sintéticos. Localmente o comando `offline` com Python 3.13 recebeu exclusivamente por stdin o snapshot preliminar decifrado em memória e validou catálogo, integridade, referências e presença do fator administrativo.
- `verify.py` compara dois arquivos SQLite fechados e independentes, com igualdade byte a byte por SHA-256. Nunca aponte para a origem ativa. `runtime.py` não cria automaticamente um banco ausente. `accounts.py` conserva scrypt, AES-GCM dos fatores de membros e o último intervalo consumido. `catalog.py` usa as regras geradas do portal.
- Ainda faltam validação HTTP, telas, administração, rotinas e transferência definitiva. Teste de terminal não libera a publicação. Manter a v6.3.4 no ar.

## Ensaio real no destino · 26/12/2026

O terminal do Plano M abriu a cópia preliminar autorizada de 39 tabelas. Passou a comparação do SHA-256 do SQLite antes e depois da transferência, dos bytes escritos e relidos, integridade, referências, existência do MFA, catálogo paginado e consulta de visualizações. A autenticação de pessoas reais e o envio de e-mails ainda não foram testados. Nenhuma postagem ou cobrança foi disparada pelo ensaio.

Para repetir em diretório privado vazio, verifique o SHA-256 do ZIP recebido no cPanel, execute `python3 -I portal-check.zip recipient` e confira o identificador da parte pública. Na máquina de origem execute `node hosting/plan-m/reseal.mjs <backup-cifrado> <arquivo-privado-local> <publica-destino-hex> <identificador> <saida>`. O segredo da origem não é enviado. Envie a saída cifrada como `staging.enc`, compare o SHA-256 do envelope e execute `python3 -I portal-check.zip rehearse`. O leitor usa somente a cópia descartável e abre SQLite com mode=ro e immutable=1. A chave de uso único e o banco de teste são removidos. Confira a limpeza mesmo se houver falha e retire o envelope duplicado. O ensaio foi encerrado com a limpeza confirmada. Não é uma implantação.

## Ensaio isolado da aplicação original

1. Validar Node.js 24 persistente, SQLite local gravável, Python, FFmpeg, bibliotecas nativas, HTTPS, armazenamento privado fora da raiz pública e reinício automático. Conferir a compatibilidade das dependências com o destino. Não substituir outros sites ou zonas DNS.
2. Restaurar uma cópia privada em pasta vazia. Preservar chaves de MFA, e-mail, backup, credenciais e a caixa cifrada existente. Não executar a configuração inicial de TOTP, limpeza ou diagnóstico. Preservar a chave privada de backup fora da hospedagem.
3. Bloquear saídas externas durante o ensaio. Usar `createApp` em processo isolado sem iniciar os agendadores. Apenas definir `AUTO_SYNC=false` não impede `instagram.start()` de tentar renovar credenciais e consultar a Meta.
4. Rever `BASE_PATH`, `VITE_BASE_PATH`, `PUBLIC_ORIGIN`, `ADMIN_ORIGIN`, cookies, proxy HTTPS, caminhos de armazenamento, socket, pastas de cópia e ferramentas. Conferir endereços no guia, relatório estatístico, integração de imagens, ponte administrativa, fila pendente, links públicos e perfis externos. A mudança de domínio não carrega preferências locais e sessões do navegador.
5. A recuperação de conta usa SMTP do Alwaysdata. Preparar e validar o remetente no destino sem trocar a chave dos endereços dos membros. Conferir entrega e recuperação em conta de teste. Não desativar recursos compartilhados com o Ameríndia.

## Troca e retorno

1. Suspender entradas e rotinas da origem, esperar operações em andamento e registrar o estado da fila. Gerar a cópia final consistente pelo processo proprietário ou após parada confirmada. Nunca abrir SQLite ativo por SSH. Sincronizar também as alterações nos arquivos e credenciais até a parada.
2. Verificar hashes e integridade do banco e dos arquivos. Comparar todas as tabelas antes da primeira escrita, inclusive somas de visualizações e pesquisas, contas, fatores, relatos, metadados, publicações, métricas, orçamento, histórico e fila. Tratar o Radar separadamente.
3. Testar acesso HTTPS, links, catálogo, mídia, Radar, login com o autenticador existente, moderação, cópias cifradas e recuperação. Validar o domínio efetivo e a versão em `api/versions`. Ativar um único executor de rotinas. Não repetir publicações de resultado incerto.
4. Se falhar antes da abertura, restaurar o tráfego na origem e reativar somente seus agendadores. Se o destino já aceitou alterações, congelá-lo e preservar os dados novos antes de reconciliar e voltar. Não restaurar a cópia preliminar sobre dados posteriores.
5. Somente após a validação completa e uma restauração de prova fora da origem, retirar serviço, tarefa de saúde e arquivos exclusivos do Voz no Alwaysdata. Conferir o Ameríndia antes e depois. Não excluir conta, raiz compartilhada, DNS, e-mail ou recursos do outro projeto.

## Autenticador de membros

Ativação com senha e confirmação TOTP em cinco minutos. Envelope AES-GCM e contadores compatíveis com o servidor Node. A confirmação encerra sessões anteriores e consome o passo usado. A recuperação por e-mail não remove o fator. O selftest sintético validou rejeição de senha inválida, troca de usuário, reuso do código, substituição indevida e sessão antiga. Não executar ativação sobre contas migradas. O fator administrativo permanece separado.

## Gestão em homologação

O pacote privado vdp-gestao-01 passou no servidor do Plano M com banco sintético e SMTP simulado. Foram testados login e ativação MFA, perfis separados, sessão revogada, limites de cadastro, leitura de indicadores e da fila, controles de ferramentas, vínculo de sala, comentários, bloqueio de conta e aprovação de relato com consentimento, anonimato e retirada. A chave de moderação existente só pode ser lida pelo administrador. Não há troca dessa chave. Ainda faltam operações editoriais, avatar novo, execução das rotinas, imagens, validação via interface real e SMTP. Estado de integração desativado no adaptador de teste.

## Entrega de páginas e mídia no Plano M

Build de ensaio com VITE_BASE_PATH=/, node scripts/version.mjs e vite build --outDir tmp/hostgator/root-portal. Depois rode node hosting/plan-m/package.mjs --site. Fora da raiz pública, valide SHA-256 e rode python3 -I pacote.zip site-test HOST_TEMPORARIO. O teste extrai apenas a lista de arquivos permitidos, gera uma rota CGI com autorização efêmera e usa SQLite sintético. Não apontar para o domínio definitivo. O painel, o HTML de leitura e os PDFs ficam em pasta privada. Fotos novas passam por reprocessamento PHP GD. A raiz do domínio próprio ainda precisará de um instalador específico e de verificação HTTPS.

Em 27/12 o teste vdp-site-01 falhou antes de criar o CGI por falta de importação do relógio. O vdp-site-02 passou no host temporário, incluindo Apache, HTML com notícia escapada, JavaScript, catálogo, JPEG, PDFs, login administrativo com TOTP, painel, edição de foto e saída. Painel de dados respondeu 401 antes e depois da sessão. Confirmada remoção do CGI. Não comprova interação em navegador, envio real de e-mail, IA ou publicação na Meta.

## Conferência independente do catálogo e dos indicadores

Após empacotar, no computador privado com Node 24 e Python com sqlite3.deserialize, execute node hosting/plan-m/check-snapshot.mjs ARQUIVO_CIFRADO CAMINHO_DA_CHAVE_PRIVADA. Nunca envie a chave privada ao servidor. Abre a cópia offline em memória, confere integridade, referências e fator administrativo. Compara em bases temporárias na memória as projeções públicas do Node e do Python. Exclui do comparativo somente o instante de geração das visualizações. Nenhum valor de usuário é impresso. Em 27/12 a cópia preliminar de 39 tabelas passou nas seis consultas de catálogo e seis estatísticas (padrão, notícias, legislação, relatos, SP, concursos). Repetir após a suspensão das escritas, junto da comparação byte a byte, dos arquivos externos, da restauração e dos totais privados.

## Cópia periódica do banco

snapshot.py usa a API SQLite de backup, verifica integridade e referências, comprime e cifra com a chave pública do proprietário. O comando privado python3 -I pacote.zip daily-backup exige pasta restrita fora da raiz web, com portal.sqlite e backup-public.pem. Não usar na origem. Bloqueio de concorrência em Linux, duas gerações e intervalo de 24 horas. Sem tarefa agendada até o corte. A chave privada fica fora das hospedagens. Manter cópias externas independentes da mídia, configuração, chaves e Radar.

Após o pacote, node hosting/plan-m/check-backup.mjs validou localmente com chave efêmera e banco sintético a leitura pelo módulo Node original, a restauração em SQLite, a rotação e a preservação da última cópia em caso de falha. Ainda testar no destino com o destinatário definitivo.

## Regressão automática e retomada do Render

A verificação no GitHub também empacota os contratos e roda selftest e check-backup com banco sintético, sem credenciais, acesso à Meta ou disparos de e-mail. O ensaio de vídeo repetido após inatividade demorou 40,771 s no total, dos quais 27 s de codificação. Rejeição sem assinatura, deduplicação e leitura parcial MP4 passaram novamente. Não houve postagem. O tempo observado não garante prazo de publicação.

## Edição na homologação

O pacote vdp-editorial-01 passou em 27/12 na HostGator com dados sintéticos. O empacotamento deriva contratos de server/domain.js. editorial.py valida campos, datas, endereços, coordenadas, consentimento e regras de publicação dentro da transação do painel. Testados cinco tipos de rascunho, edição, revisão, data da primeira publicação, arquivamento, bloqueio de republicação após retirada, relatório de escolas e gravação da pausa. A pausa ainda depende da execução das rotinas no destino. A área de gestão anterior descreve o ensaio inicial. As fotos e a edição já possuem testes posteriores. O endereço público e as rotinas continuam na origem.

## Ensaio de restauração na HostGator

O selftest Linux do vdp-backup-01 passou no cPanel em 27/12. Em pasta privada temporária com SQLite sintético e chaves descartáveis, confirmou bloqueio de execução concorrente, intervalo diário, permissões, falha com destinatário inválido sem sobrescrever a última cópia e rotação. As duas gerações foram abertas isoladamente e conferidas por integridade, referências, presença de MFA e totais distintos de visualizações. Nenhuma rotina foi agendada. Repetir a restauração da cópia final fora da hospedagem com a chave do proprietário.

## Assistente no Plano M

O pacote vdp-agente-01 passou no cPanel com provedor simulado e dados descartáveis. conversation.py usa a política, textos e instruções gerados a partir do portal. As consultas exigem sessão de membro, CSRF e consentimento. O contexto se limita ao catálogo público de conteúdo e oportunidades, histórico enviado e trecho fornecido. As sugestões iniciais e o pedido de região funcionam localmente. A seleção diferencia vagas privadas e concursos, remuneração e distância entre sedes municipais. A área acadêmica continua bloqueada no adaptador.

Em settings.json privado, a seção ai segue os campos de aiConfig do Node, sem valores secretos no pacote. Sem configuração permanece desativada. gemini.py usa ai_usage, respeita a pausa, as reservas anteriores, o orçamento máximo de R$ 25, limites de conexão, minuto, dia e consumo acumulado quando configurado. O custo é uma estimativa compatível com o código anterior. Bloqueia chamadas simultâneas e não repete falhas. Exercitados saldo, pausa após 429, consentimento, privacidade, respostas sem fontes e classificação das vagas. Faltam validar provedor real, conferir condições e modelo antes do corte e recuperar a reutilização privada temporária de respostas. Não executar com credenciais reais em paralelo à origem.

## Conferência de mídia fora dos servidores

No computador privado, com Python com sqlite3.deserialize e cryptography, executar python hosting/plan-m/check_media.py DIRETORIO_CIFRADO CHAVE_LOCAL BASE_RADAR. Lê os blocos cifrados de content e schools e a cópia SQLite em memória, verifica tamanhos, hashes dos TARs e assinaturas de formato. Falta de qualquer foto referenciada, mídia da fila, capa ou do arquivo de referência do Radar bloqueia a conferência. Verificar também os hashes finais no destino. O ensaio não testa a reprodução integral de vídeos.

Na cópia preliminar de 26/12, presentes 54 fotos distintas referenciadas, 103 mídias da fila e 6 capas. Radar geo-v2 idêntico. Foram excluídos da contagem 15 arquivos vazios em profile-cache. Nenhuma das 51 URLs da última leitura oficial correspondeu a uma prévia íntegra em cache. URLs de CDN podem mudar. Refazer a leitura autorizada do perfil e validar prévias no painel. Preservar os vídeos anteriores na cópia externa independente e resolver sua exibição sem armazenar vídeo na hospedagem compartilhada. Não usar a mídia efêmera do Render como backup.

## Prévias privadas com URL expirada

A conferência de 28/12 também cruzou media_id exato com o snapshot privado do perfil. Os 50 posts da última sincronização têm uma imagem ou capa correspondente. As 51 entradas citadas acima incluem o avatar. delivery.py usa primeiro o cache oficial válido, depois só aceita correspondência única de publicação pelo ID oficial com asset local. Um ID desconhecido não recebe a imagem de outro post. A foto do perfil ainda requer atualização pela Meta. Isso não recupera o vídeo no navegador. O MP4 original permanece na cópia externa cifrada.

Ensaio HTTPS vdp-site-03 na HostGator com fixture local, sem Meta. HTTP 401 sem sessão e após saída, 200 com MFA para a capa e o download, 404 para outro ID. Conteúdo binário conferido. O teste removeu o CGI temporário.

## Vínculo e credenciais · 28/12/2026

O cPanel confirmou vozdoprofessor.com.br em raiz própria, sem compartilhar public_html. Nenhuma troca de DNS ou e-mail nesta etapa. O A público ainda apontava para a página de espera. O MX aponta ao próprio domínio, portanto revisar a entrega de e-mail antes de alterar o A. A associação do domínio não é publicação do portal.

Com autorização do proprietário, seal-config.mjs recebeu apenas o pacote privado de configuração da versão estável por stdin por SSH com host conferido, sem SQLite. Comparadas as chaves de MFA e vínculo de e-mail e a identidade da Meta com a cópia anterior. Foram enviados somente os campos necessários do Voz e a chave pública de backup. Nada de senha do provedor anterior, chave SSH, chave privada de restauração ou frase da moderação. O autenticador do proprietário depende também da migração do banco final.

O servidor gerou um destinatário X25519 de uso único com recipient em subpasta cred-v1 privada. O envio usou o envelope do projeto e SHA-256 conferido no destino. O import-config recusou sobrescrita por desenho. O selftest Linux validou o ciclo sintético e recusou um cofre truncado. O pacote real passou na leitura após gravação cifrada, em vault privado com diretório 0700 e arquivos 0600. A chave temporária foi removida. A chave local do serviço fica separada do arquivo cifrado no mesmo servidor, portanto não protege contra controle total da conta. Não conceder acesso ao Render ou à raiz web. Rotacionar em novo diretório versionado, nunca sobrescrever uma versão válida. As integrações ainda não estão ativas.

## Integrações privadas de leitura · 28/12

No cPanel, provider-check executado dentro do diretório de credenciais. Passaram a consulta aos metadados do modelo Gemini e as consultas oficiais da Meta ao perfil voz.professor, últimas publicações, foto do perfil, capa de Reel e leitura da cota de publicação. Não gerou resposta de IA, não enviou e-mail e não publicou. O teste de leitura não garante autorização ou sucesso de uma publicação futura. O perfil é consultado novamente antes do corte.

A zona do cPanel indica ns138 e ns139 da HostGator. A zona pública ainda estava em dns3 e dns4. Conferir registros existentes e permissão antes de alterar. O HTTPS direto com o domínio no servidor novo ainda não apresentou um certificado correspondente. Não desativar validação TLS.

## Arquivos do destino · 28/12

Cópia preliminar de 224 arquivos presente fora da raiz pública na HostGator. O conjunto contém 55 imagens do portal, 106 artes e capas, 54 fotos de apoio, 8 arquivos de metadados e a base geográfica geo-v2. A versão assets-v1 não contém vídeos, trilha, perfis em cache, credenciais nem a base de contas. Os MP4s anteriores permanecem no arquivo externo privado. A entrega não substitui a sincronização final.

Para outra geração, criar destinatário temporário com recipient em nova pasta assets-vN restrita e vazia. No computador privado, assets.py DIRETORIO_CIFRADO CHAVE_LOCAL BASE_RADAR DESTINATARIO_PUBLICO CONFERENCIA ARQUIVO_CIFRADO. Transferir vdp-assets-NN.enc para a pasta privada superior, comparar SHA-256 do ZIP do programa e do envio e executar receive-assets dentro da pasta da geração. Cada bloco cifrado é validado e o arquivo gravado é conferido por tamanho e SHA-256. O ensaio na HostGator verificou integridade SQLite, total do catálogo, busca de Franca e ficha pelo identificador. A chave temporária foi removida após confirmação. Não apontar as páginas públicas para a pasta de recebimento.

## Ensaio conjunto de 28/12/2026

O comando combined-check em check-v2 recebeu o backup diário reenvelopado para o destinatário temporário do servidor. Foram conferidos os dois SHA-256 antes da execução. O SQLite foi aberto como imutável em diretório privado temporário. A HostGator passou nas verificações de integridade, relações, 39 tabelas, presença do MFA do proprietário, leitura do catálogo e série de 12 meses. Nenhuma incompatibilidade com a chave dos fatores de membros ou dos registros de sala encontrados. Conferidas 157 referências distintas a JPEG, incluindo capas, a identidade da conta e as 50 prévias. A cópia não mudou de bytes durante o teste. O programa eliminou a cópia em claro e a chave privada de transporte após o sucesso.

A comparação local com o dia 26 encontrou mais um registro de métricas do Instagram. Em 28/12 passaram também a comparação de 6 relatórios e 6 consultas do catálogo com Node, 8 casos do Radar, a restauração de duas gerações sintéticas e os testes de sessão. Ensaio não equivale a ativação. Repetir com o backup final em nova pasta e chave, parametrizando os nomes antes da execução. Ainda validar DNS, HTTPS, entrega de e-mail, acesso com autenticador real, agendamentos e reconciliação final sem duas origens gravando.

## Configuração do CGI e correio · 28/12

Para uma versão privada em app-vN abaixo de voz-professor-migracao, o CGI exige arquivos restritos portal.sqlite, schools.sqlite e settings.json. Chaves exatas de configuração: origin (HTTPS canônico), credentials (nome da geração cred-vN), active, admin, ai e mail (booleanos). Somente active verdadeiro permite abrir a base e os outros controles são independentes. Sem arquivo válido o serviço falha fechado. Manter desativado até o corte. O caminho de teste com chave avulsa é exclusivo de hosts temporários. A configuração web não devolve o token de publicação ou o destinatário do backup. A expiração da credencial da Meta não invalida o login.

Código de cadastro e recuperação preparado para o transporte local /sbin/sendmail, sem senha da hospedagem anterior, sem shell e com destinatário validado. Remetente previsto acesso@vozdoprofessor.com.br, ainda sem ativação. O selftest passou no Linux do cPanel incluindo configurações proibidas, formato MIME, recusa de endereço com quebra de linha, desafio de uso único, revogação das sessões e rotação de backups. Transporte simulado. A existência do executável não comprova entrega. Antes de ativar, confirmar autorização do remetente, SPF e DKIM, testar envio para destinatário autorizado e verificar recebimento real.

## Ensaio de versão privada · 28/12/2026

A área de recebimento do cPanel é de propriedade da conta e não pode ter escrita de grupo ou terceiros. Aplicação e bases ficam mais abaixo em runtime/app-vN, com runtime e a aplicação em modo 0700. Cofre e lotes de dados permanecem em subpastas privadas irmãs de runtime. Nenhum arquivo em claro é colocado no diretório de envio ou na raiz pública.

Gerar o ZIP com --site depois do build com base /. Criar uma pasta privada nova check-vN, executar recipient dentro dela, validar a impressão pública e usar reseal.mjs sobre uma cópia consistente da origem. O lote vdp-data-NN.enc e o ZIP vão no diretório de recebimento. Verificar ambos com SHA-256. Dentro de check-vN executar python3 -I ../PACOTE.zip release-test app-v1 cred-v1 assets-v1 ajustando as gerações. Também é possível usar combined-check cred-v1 assets-v1 para conferir somente os dados. Cada ensaio bem sucedido consome sua chave. O modo release-stage é reservado à transferência final, exige uma geração nova, mantém o serviço inativo e não instala CGI nem cron. Nunca reaproveitar o backup diário como cópia final se a origem continua aceitando escritas.

O ensaio release-test no Plano M passou com o backup diário real, 39 tabelas, 157 referências de imagem e 50 prévias. As chamadas internas em uma segunda cópia descartável verificaram saúde, configuração, catálogo, estatísticas, sessão anônima, home, leitura, dois PDFs e rejeição de host/HTTPS inválidos. Banco principal do ensaio permaneceu idêntico, chave temporária e diretório do teste removidos. Ainda não foi um acesso pelo navegador no domínio final.

## Métricas no destino · 28/12

social-test dentro de cred-v1 faz apenas GET na Meta e usa uma base em memória. O teste real no Plano M recuperou o perfil, avatar e publicações. Na publicação mais recente vieram alcance, visualizações, compartilhamentos, salvamentos, visitas ao perfil e interações totais. A segunda tentativa de coleta do dia foi bloqueada no ensaio. Nenhum post foi criado. A disponibilidade depende da mídia e das permissões.

social-refresh no ZIP da aplicação exige uma versão ativa, gestão habilitada e marcador privado runtime/social-active correspondente à geração. Não criar o marcador ou agendar enquanto a origem estiver operando. O perfil mantém o intervalo de 15 minutos e preserva a última leitura se houver falha. A coleta reserva o dia uma vez, após 19h de Brasília dentro da janela configurada, com a integração em modo API e depois da rotina editorial. Consulta até 20 publicações. Métricas ausentes permanecem nulas. Testados dados sintéticos, indisponibilidade, horários, reserva e recusa de execução fora da versão ativa. A rotina de leitura não é o publicador. A migração da publicação, rotinas editoriais, paridade acadêmica, acesso definitivo e corte seguem pendentes.

## DNS, correio e HTTPS · 28/12/2026

Mudança e e-mail de teste autorizados pelo proprietário. O portal HostGator e o Registro.br confirmaram a delegação de vozdoprofessor.com.br de dns3/dns4 para ns138/ns139.hostgator.com.br. Os servidores novos retornam 192.185.177.96. Há MX local, SPF e DKIM na zona. Foi enviado um único teste por sendmail com o remetente de acesso e o Gmail do proprietário exibiu a mensagem na caixa de entrada. Nenhum produto adicional ativado. O recebimento confirma o transporte naquele teste. O fluxo real de cadastro e recuperação ainda deve ser conferido no corte.

AutoSSL do cPanel validou o domínio raiz e www. Inicialmente a raiz vazia respondia 403. O comando transition instala apenas em raiz dedicada vazia ou com a mesma regra. Entrada provisória 302 sem cache, GET ou HEAD da home e painel para as páginas HTTPS estáveis no Alwaysdata. Sem transmissão de parâmetros. API não redirecionada. Não retirar a origem enquanto existir essa regra. Para desfazer a entrada, conferir o conteúdo idêntico a transition.htaccess e guardar uma cópia antes de substituir. Não tocar em .well-known ou em public_html. Na reversão após escritas preservar e reconciliar os dados novos primeiro.

O diretório cgi-bin do domínio adicional não herda o tratamento do domínio principal. O primeiro ensaio devolveu o script efêmero como application/cgi, sem segredos ou dados reais. O arquivo foi removido. site_probe.py passou a configurar SetHandler cgi-script apenas para o arquivo efêmero em diretório dedicado, verificar JSON e recusar a exposição do código. Reproduzir a regra específica para o manipulador final, proteger o acesso direto e testar antes de servir dados reais.

O ensaio site-test-direct vozdoprofessor.com.br com TLS e endereço do destino verificado passou em saúde, estáticos, leitura, catálogo, imagens, PDFs, login MFA descartável, edição de perfil, prévias, saída e bloqueio de sessões. Handler removido. O teste com resolução normal oscilou por propagação, com timeout e recusa do IP antigo. Conferidos zero arquivos CGI e pastas temporárias depois. Repetir site-test vozdoprofessor.com.br sem IP fixado. Cada conexão valida o endereço antes do envio. A HostGator indica até 24 horas de propagação.

## Edição diária privada e DNS · 28/12/2026

O pacote exporta as nove fontes do Node, municípios prioritários, bases de referência e esquemas. feed-check faz apenas consultas públicas sem banco ou Gemini. Na segunda consulta local foram elegíveis dez itens da EBC, dois da Câmara, quarenta da ALEAC e 23 e 13 leis do Senado nos dois anos consultados. Franca e IFSP indisponíveis nessa amostra. Ausência de candidatos nas demais fontes não equivale a falha. Não houve publicação.

daily-refresh requer settings ativo e marcador restrito runtime/daily-active com nome da geração. Desligado até encerrar as escritas da origem e conferir a transferência. Reserva ai_daily_runs a partir das 08h de Brasília. Recupera edição incompleta com intervalo de três horas até três tentativas. Limites de 20 notícias, três referências e três concursos. Leis do Senado em rotina independente, até seis por dia. URLs conhecidas e itens arquivados ficam intactos. Somente trechos elegíveis acima do limiar de 300 caracteres entram em lote no controle de gastos existente. Os testes usam IA simulada e banco em memória. Ainda conferir a hospedagem, cron, renovação da análise estatística e fila de publicação. Não usar um ensaio como cópia final.

Às 10h de Brasília o Registro.br passou a mostrar outros servidores, da Cloudflare. Os servidores de destino da HostGator seguem respondendo, mas a nova autoridade não forneceu A nem MX na consulta das 10h13. Suspender a troca definitiva até esclarecer a mudança e confirmar a resolução pública de site e correio.

## Fila e reconciliação da Meta · 28/12

A delegação voltou a ns138/ns139 na HostGator e no Registro.br às 10h17 de Brasília. O Google DNS voltou a exibir o IP e MX corretos. Ainda houve resposta negativa de cache da Cloudflare no computador. Conferir novamente. No cPanel o pacote 6f91362 passou no selftest e na leitura de fontes com os mesmos resultados locais. O ensaio HTTPS direto passou e a primeira repetição via DNS comum falhou antes de instalar o ambiente de teste.

ig_queue preserva o marco de ativação e normaliza URLs, incluindo variantes com rastreio. O painel pode pausar, configurar janela, identificar novas entradas e reverificar apenas itens sem envio. ig_send separa pedidos de criação e publicação, registra intenção antes da rede e exige novo exame da matéria e configuração antes de cada envio. Uma falha ambígua exige reconciliação, nunca uma publicação substituta. A integração permanece inativa no destino. Testes locais com conta simulada passaram para as duas interrupções, sucesso, pausa, horário e histórico. Sem envio real.

## Artes, fila privada e domínio · 28/12/2026

O pacote vdp-fila-01.zip passou no teste local e no art-test pelo cPanel. PHP GD compôs capas reais com fotos sintéticas e fontes DejaVu instaladas na HostGator. O teste simula Render e Meta sem criar publicações. A geração real de vídeo foi validada separadamente no Render Free. O site-test vozdoprofessor.com.br na HostGator passou por DNS normal, sem IP forçado, incluindo MFA de teste, painel, logout, imagens, catálogo, páginas e PDFs. Zero pastas e CGI temporários após o ensaio. Na consulta local, Google e Cloudflare DoH apontavam à HostGator. Houve divergência na resolução local, repetir antes do corte.

O comando publish-next exige versão privada ativa, marcador runtime/publisher-active restrito contendo a geração app-vN e bloqueio exclusivo. Permanece inativo no destino. ig_worker prepara um item por execução, ig_art monta as capas e envia três fotos distintas autorizadas ao serviço de vídeo assinado. A entrega JPEG externa fica restrita à janela de envio. O MP4 é temporário no Render. A capa fica na HostGator. Testar entrega integrada, conciliação da fila migrada, estatísticas automáticas e acesso real após cópia final. Não ativar cron nem retirar a origem antes de garantir uma única instância com escrita.

## Troca reversível e ensaio de vídeo · 28/12/2026

A partir da geração instalada, executar python3 -I portal.zip switch OPERAÇÃO app-vN [SHA256]. O comando mount confere os arquivos estáticos com o pacote e exige o redirecionamento original, sem outros arquivos no domínio além dos recursos do cPanel. A montagem não libera o banco. Antes da estreia, unmount desfaz a montagem. Não executar nenhuma etapa em public_html nem no Ameríndia. O ensaio usa uma pasta descartável no selftest Linux.

- Antes de start-after-freeze, parar gravações e jobs da origem, obter cópia fechada final, verificar as 39 tabelas, arquivos, métricas, fila, MFA e chaves. Passar o SHA-256 da cópia externa já verificada. O hash confere os bytes, não prova que a origem parou. Não iniciar se houver qualquer divergência ou tentativa Meta pendente de conciliação. Os marcadores de automação precisam ser habilitados separadamente. O backup diário também exige geração ativa.
- pause aguarda o término das requisições e processos agendados e troca para manutenção. Confirmar ausência de gravadores. Copiar separadamente banco, dados de mídia, configurações, vault e chaves. Para retomar no mesmo servidor, resume exige o novo hash. Revalidar os marcadores. Nunca usar banco aberto nem ignorar WAL ou journal.
- Para voltar, restaurar e conciliar os dados novos antes de ligar a origem. Só depois da verificação independente executar return-after-reconciliation com o SHA-256 atualizado da cópia de destino já conciliada. O comando recupera o redirecionamento e preserva a pasta do aplicativo pausado. O programa não sincroniza servidores sozinho.
- art-render-test usa as imagens sintéticas do pacote e a assinatura privada da HostGator para gerar um vídeo no Render e validar a faixa inicial do MP4. A Meta é simulada. Links antigos de itens aguardando envio mudam para o novo domínio só antes da primeira tentativa.

Testes locais de contratos e restauração do backup Python no Node passaram. Verificar a etapa Linux no GitHub e no cPanel antes do uso. Nenhuma mudança no serviço ativo.

## Ensaio da instalação e síntese diária · 28/12/2026

Pacote f486119 em área privada da HostGator, app-v1 INATIVO, assets-v2, cred-v1. A base de ensaio é uma cópia periódica e não autoriza a virada. O cPanel confirmou o hash dos dois envelopes, validação de 228 arquivos, Radar, 39 tabelas incluindo a interna, chaves da sala e autenticação, 158 imagens referenciadas e 50 prévias. Na máquina do proprietário o material externo cifrado inclui os 7 MP4 da fila. O Radar coincidiu por SHA-256 com o da origem. Há dois itens antigos incertos sem identificador de contêiner ou mídia. Mantê-los bloqueados sem reenvio. O teste HTTPS da versão passou no domínio em área efêmera. A prova em pasta temporária passou por montagem, desmontagem, bloqueio dos gravadores, pausa, retomada e restauração da entrada anterior com retenção de dados. Não foi uma reversão do site de produção.

art-render-test funcionou do cPanel até o Render Free com MP4 em 48,8 segundos, resposta 206 e geração GD. Sem chamada à Meta, sem publicação real e sem dados de leitores. A origem ainda publica sozinha.

daily-refresh agora também executa a síntese de estatísticas após a edição. O Gemini recebe só contagens do catálogo e o período. Reutiliza ai_usage e a reserva diária existente. O cache v3 segue os totais editoriais sem invalidar por novas visitas. Mantida a leitura de v2 e a tentativa única por dia. Passou localmente com Gemini simulado. Gerar outro pacote antes do corte.

## Agendador privado do Plano M

Um único cron a cada 15 minutos, conforme o [limite do plano](https://suporte.hostgator.com.br/hc/pt-br/articles/30814729836435-Como-funciona-um-trabalho-cron). Instalar pelo comando timer-setup a partir do pacote conferido, no diretório privado. Programar python3 -I "$HOME/voz-professor-migracao/runtime/timer.py". O processo sai ao terminar. Sem runtime/serving o único resultado é um sinal de atividade em heartbeat.json. Não acessa os dados nem chama provedores nessa fase. O bloqueio timer.lock evita sobreposição.

Depois do corte, só habilitar daily-active, social-active e publisher-active (arquivos privados 0600, cada um contendo o nome da versão ativa) ao validar o banco, a autenticação e o encerramento das rotinas antigas. O backup tenta a cada hora e conserva a janela de 24 horas. A edição usa America/Sao_Paulo a partir de 08h. As métricas e a fila continuam com limites próprios. A frequência do cron não indica a frequência das postagens. Verificar heartbeat.json e os registros dos módulos. Um retorno ok pode representar uma rotina sem trabalho elegível.

## Estado do cron e controles do painel · 28/12/2026

O pacote 727bdbc passou no GitHub Actions e no cPanel. O crontab da HostGator recebeu uma única linha do Voz, após salvar e comparar a configuração anterior. Execução manual em espera às 15h45 de Brasília, sem tarefas nem acesso ao banco. Verificar se o horário em heartbeat.json avança em execução agendada. O portal privado de ensaio app-v1 não deve ser ativado.

A versão seguinte recupera api/diagnostics (consumido por Versões), POST administrativo de atualização do perfil e verificação editorial. Pedidos aguardam o próximo ciclo elegível, com uma única solicitação pendente por módulo e resposta 202. Exigem autenticação, CSRF e marcador de ativação. Reconsulta social solicitada respeita dez minutos desde a última tentativa. A verificação manual da edição pode antecipar nova tentativa após 15 minutos em caso de falha ou espera. Preservar teto de três tentativas diárias, proteção de execução em curso e orçamento. Os testes locais com dados de demonstração passaram.

## Candidata 6.4.0 e pausa controlada

O agendador do cPanel executou sozinho às 20h15 de 28/12, com estado waiting e zero jobs. Não habilitar cron na origem e no destino simultaneamente. A configuração pública de produção ainda é a 6.3.4 até a troca.

O utilitário hold.mjs é um ponto de entrada temporário no serviço HTTP do Voz em releases/hold-N/server/index.js, com package.json, ambiente e módulo de criptografia da versão original. Conferir current e a versão 6.3.4 antes da substituição atômica. Reiniciar apenas o serviço Voz e verificar o 503 de manutenção. O marcador privado capture só deve ser criado depois da pausa. O processo HTTP proprietário faz a cópia SQLite em modo de leitura e grava o envelope cifrado. O terminal só transfere o envelope. A cópia é bloqueada se houver edição ou envio em curso. Verificar integridade, chaves, mídia e conciliação antes de abrir. O marcador forward permite redirecionar apenas navegação de leitura após ativação. Formulários, APIs e parâmetros não são encaminhados.

Antes da primeira gravação no destino, o retorno é apontar current para releases/20261221-v634 e reiniciar somente o Voz. Depois da primeira gravação pausar ambos, preservar e conciliar conforme a seção de troca reversível. Não remover os dados durante a validação.

## Troca de produção · 28/12/2026

Às 20h41 de Brasília, https://vozdoprofessor.com.br/ passou a servir a 6.4.0 (0ebf6e23eda0, tag v6.4.0) no Plano M, geração app-v2. A versão Node anterior é 31153a5. Alwaysdata está com o Voz em hold-20261228, encaminhando navegação ao novo domínio. Ameríndia segue independente. **Não religar a aplicação anterior sem pausa e conciliação dos dados novos.** app-v1 foi apenas ensaio.

A origem foi congelada antes da cópia pelo processo HTTP. O arquivo transferido e o SQLite no destino passaram por comparação SHA-256, integridade e chaves estrangeiras. Verificadas 39 tabelas, fator administrativo, chaves da sala, catálogo (193 itens), total do relatório (323), Radar (184.719), identidade da conta social, 158 imagens referenciadas e 50 prévias. Os sete MP4 históricos estão na reserva externa cifrada, fora da hospedagem compartilhada. Os envelopes de mídia e captura final ficam no espaço privado do proprietário, respectivamente nos conjuntos hostgator-preflight-20261228-pm e hostgator-frozen-20261228. Proteger separadamente a chave de restauração. Não reenviar os dois itens antigos de resultado incerto.

O portal, painel, sessão, diagnóstico, catálogo, estatísticas, metadados de escolas e PDFs responderam por HTTPS. Após confirmar o redirecionamento da origem, habilitamos as três rotinas apenas no destino e verificamos a gravação da cópia cifrada local. Às 20h45 o agendador executou daily-refresh, publish-next e social-refresh com retorno ok. Isso não comprova uma nova publicação. A edição do dia, na origem, foi parcial. Validar uma edição das 08h, publicação elegível, acesso real ao painel com MFA, caixa de relatos e recuperação antes de retirar o serviço antigo. Não trocar links históricos do Ameríndia.

## Guia de uso do Portal 6

O gerador scripts/build-guide.py usa agora a raiz do domínio próprio. Mantém PUBLIC_ORIGIN e BASE_PATH para testes. As seis páginas foram renderizadas e os 25 links internos conferidos. A edição explica login, armazenamento por conta, dados restritos ao navegador anterior, IA, Radar, consentimento, estatísticas e recuperação. Na produção o guia é servido pelo CGI de pages/guias. Preservar o pacote anterior e atualizar também a cópia correspondente em site/guias no pacote privado sob bloqueio do tráfego. Validar layout e comparar o arquivo baixado com public/guias. Não alterar o banco ou recriar a geração por causa do documento.

## Validação após o corte e candidata 6.4.1 · 28/12/2026

Proprietário confirmou login com o mesmo autenticador. Painel mostrou cópia às 20h42, leitura oficial de 50 posts, 102 publicados, 26 em revisão e 2 sem confirmação. Não reenviar automaticamente. Novo ensaio isolado no cPanel obteve 3 imagens CC0 e um MP4 do Render em 39,9 s. Envio à Meta simulado. Aguardar edição e publicação naturais no destino. O teste de login não comprova o acesso à caixa nem o recebimento real de recuperação de senha.

O antigo RSS da URE de Franca devolve 301 para uma página HTML. No Plano M, boards.py trata os editais regionais como oportunidades, não como notícias ou publicações do Instagram. Somente metadados datados, com filtro de resultados e link do aviso remetido pela instituição. Nenhum arquivo de terceiros baixado. O portal do IFSP bloqueou a coleta da hospedagem com HTTP 403. O novo leitor usa apenas as seções públicas de novos concursos e inscrições, até três endereços do mesmo domínio, com intervalo de 10 segundos e data de origem obrigatória. Se indisponível, conservar o diagnóstico e os links oficiais na interface. Não contornar bloqueios. Testes de datas, links e triagem em daily_test.py. Mantidos limites e orçamento.

Para atualização sem migração, validar o pacote com selftest e feed-check. De dentro da geração ativa, executar via Python isolado o utilitário privado upgrade.py em modo check, passando o nome do pacote, seu SHA-256 e o identificador anterior de 12 caracteres. Conferir a origem e o hash do próprio utilitário. Usar install com os mesmos parâmetros somente após check. Rejeita alteração de esquema, CGI, cron e arquivos públicos de mesmo nome. Mantém os assets antigos, guarda o pacote anterior no diretório privado before-ANTERIOR-to-NOVO e restaura as páginas e o pacote em caso de erro durante a troca. A reversão posterior usa a cópia do pacote anterior com o mesmo procedimento e o identificador corrente. Não trocar SQLite, cofre ou mídia.

## Produção 6.4.1 e recuperação da cópia real · 28/12/2026

A versão 0022d2b5f8c0 (v6.4.1) substituiu a 6.4.0 sem trocar o banco, o cofre ou os agendamentos. Antes da instalação, passaram 184 testes locais, a CI, selftest e a validação dos arquivos em check. O ensaio de fontes na hospedagem encontrou 18 ocorrências de editais regionais antes de deduplicação e seleção. Isso não representa 18 vagas abertas. O IFSP continuou indisponível (403). Conferimos no navegador os links diretos em Trabalhos. Após a instalação, api/versions retornou 6.4.1 sincronizada, os 15 recursos do painel e da capa responderam 200, o catálogo manteve 193 registros, o relatório 323 e o Radar 184.719. O cron das 21h, antes da troca de código, registrou sucesso para as quatro tarefas.

A cópia da HostGator das 20h42 foi guardada sob hostgator-live-20261228, no mesmo espaço privado externo dos conjuntos anteriores, conferida por SHA-256 e restaurada em memória. check-snapshot.mjs validou integridade, fatores, seis relatórios e seis consultas. A frase local abriu a chave de moderação sem ler relatos. Para reproduzir no computador do proprietário, use `node hosting/plan-m/compare-offline.mjs hostgator-frozen-20261228 hostgator-live-20261228 2026-12-28T20:42:17-03:00`. Usa apenas envelopes privados e SQLite em memória. Todas as linhas idênticas em 38 das 39 tabelas. Em member_limits saíram nove limites já vencidos e entraram quatro registros temporários. Código 2 exige investigação de diferenças, inclusive em comparações posteriores com tráfego novo. Um teste com horário anterior à expiração confirmou a recusa.

### Antes de retirar a origem

- Comprovar no destino a edição natural das 08h de Brasília e a inclusão de conteúdo com fontes. Revisar o diagnóstico se a operação for parcial.
- Acompanhar a fila entre 10h e 20h. Conferir confirmação da Meta e link oficial de uma publicação criada após o corte. Validar Reel elegível, atualização de métricas das 19h e rotação da cópia diária. Não forçar postagem, substituir tentativa ambígua ou marcar como publicado por inferência.
- Confirmar o fluxo real de recuperação de conta sem trocar credenciais. Transporte, fluxo em teste isolado, autenticação do proprietário e chave de moderação foram validados separadamente.
- Antes de qualquer exclusão, manter reserva cifrada externa, conferir acesso aos arquivos históricos e revisar referências remanescentes. Preservar integralmente o serviço, dados, domínio e tarefas do Ameríndia. O endereço antigo do Voz ainda redireciona e não grava.

### 29/12/2026 · validação da madrugada e correções 6.4.2

À 1h30 de Brasília o agendador executou a fila e a leitura social. O último Reel confirmado pela Meta era de 28/12 às 10h01, ainda no serviço anterior. O link da bio usa www.vozdoprofessor.com.br, com redirecionamento ao domínio canônico. O código agora confere o link completo da matéria no envio de fotos e Reels. Só pode corrigir automaticamente uma legenda herdada antes da primeira tentativa e sem contêiner. Preservar as duas tentativas históricas incertas. Legendas já publicadas não foram editadas.

A API recusou profile_visits com HTTP 400 no Reel e aceitou as outras cinco métricas. Fotos aceitam as seis. A 6.4.2 seleciona os campos por formato, trata mídias antigas sem indicação de formato e preserva os campos indisponíveis como nulos. Testes sem POST real incluem link incorreto, mídia indisponível e cota esgotada.

Depois da rotação use `node hosting/plan-m/check-automation.mjs <cópia.sqlite.gz.enc> <chave-privada.pem> 2026-12-28T20:42:17-03:00` em ambiente privado com Python 3.11+ e Node 24. Só lê a cópia em memória. Compara a fila com as últimas mídias da Meta armazenadas na cópia, verifica os links por ID, as edições e os indicadores coletados. Código 1 indica erro e 2 indica evidências insuficientes. A primeira cópia das 20h42 retornou 2 como esperado. Mesmo com código 0, verificar o agendador, a data das cópias, o arquivo anterior, a restauração e as demais condições acima. A ferramenta nunca exclui dados nem autoriza a retirada sozinha.

### Implantação validada em 29/12, 1h49 de Brasília

A versão v6.4.2 (4366bee96715) substituiu 0022d2b5f8c0 na mesma geração. A atualização preservou a versão anterior em reserva privada e manteve o banco, as credenciais, a fila e os horários. Os 184 testes locais passaram e o GitHub Actions aprovou a compilação e os testes do Plano M. O servidor validou o pacote por SHA-256, ensaiou rotação e restauração de duas gerações sintéticas, conferiu fotos e Reels com envio simulado e recebeu cinco campos reais do Reel no teste social isolado. O endereço de campanha abriu a notícia de Economia Circular na rota de detalhe. Painel HTTP 200 e diagnóstico operacional.

A previsão do primeiro ciclo após a troca é 29/12 às 8h para a edição, das 10h às 20h para mídias elegíveis, às 19h para métricas e a partir das 21h para a segunda cópia. A última rotina observada à 1h45 era anterior à instalação. Conferir novamente a execução e os resultados. O arquivo latest de 28/12 às 20h42 corresponde à cópia externa restaurada. Na primeira rotação conferir que previous corresponde a ela. Uma passagem sem erros pelo agendador pode não gerar conteúdo nem uma nova cópia. Manter a origem congelada até as verificações reais.

### Versão 6.5.0 em produção · 29/12/2026, 02h17 de Brasília

O pacote bfcb5e2eb41c substituiu 4366bee96715 no app-v2. O atualizador conferiu 30 arquivos de recursos e duas páginas, guardou o pacote anterior em reserva privada e confirmou o SHA-256 instalado. Nenhuma alteração de esquema, credenciais ou tarefas agendadas. Para a interface e as regras da primeira pergunta consulte PORTAL6.md. A tag v6.5.0 identifica o código publicado.

Passaram os 184 testes Node, a verificação de sintaxe, o pacote de testes Python local e na hospedagem e o [GitHub Actions da versão](https://github.com/anddrad3/voz-do-professor/actions/runs/52454904784). No navegador local, com larguras de 390 e 1366 px, foram conferidos o menu, busca, apresentação do Bigode, convite de login, pílula de vagas e a passagem de 24 a 48 cards. Em produção foram verificados o mapa com marcadores, a navegação, controles de velocidade, painel HTTP 200, contrato da versão e a rejeição de pedido vazio na demonstração. Sem consulta paga de teste.

Diagnóstico operacional, Instagram em modo API habilitado e configurado. A última edição registrada ainda foi a parcial de 28/12 às 08h. Não há confirmação do ciclo de 29/12 ou da segunda cópia. Manter a origem preservada.

### Edição de 29/12 e correção 6.5.1

A rotina iniciou às 08h00 de Brasília e importou três processos simplificados da Unidade Regional de Ensino de Franca. Não entraram notícias nem legislação nessa edição parcial. A leitura local das fontes às 08h56 não achou notícia nova elegível. Os dez itens elegíveis da EBC já estavam no portal. Editais ficam fora da fila social por projeto.

Em `daily.py` uma edição com inserções, mas zero notícias, pode voltar a consultar só o noticiário. Mantém o máximo de três tentativas por edição, no primeiro ciclo a partir de três horas após o término anterior, ou 15 minutos quando solicitado pelo painel. A busca termina quando entra uma notícia, se houver pausa ou ao alcançar o limite. Soma as inserções, preserva os erros da primeira busca e respeita as URLs já conhecidas e as reservas de orçamento. Teste sintético em `daily_test.py` com edital às 8h, fonte indisponível na segunda tentativa, notícia na terceira e sem quarta execução. Disponibilidade de matéria nova e entrega pela Meta ainda dependem das fontes e da fila.

### Implante de 29/12 às 09h de Brasília

O agendador das 09h00min01s registrou os quatro processos sem erro antes da troca. Isso não comprova uma postagem, coleta ou novo arquivo. A versão 6.5.1 (145f0d6387b9) substituiu 6.5.0 (bfcb5e2eb41c) com pacote anterior guardado, conferência do SHA-256, [CI aprovado](https://github.com/anddrad3/voz-do-professor/actions/runs/52515626270), autotestes na hospedagem e confirmação pela API de versões. Painel retornou 200 e os três editais continuaram no catálogo. Próxima busca elegível após as 11h00min12s, se não houver pausa ou solicitação administrativa. Ainda é preciso verificar a mídia efetivamente entregue pela Meta, a coleta de métricas e a rotação com restauração da cópia nova antes de remover a origem.

### 29/12 · 6.6.0 e novas consultas

Instalado 64259033297a por atualização do código sobre 145f0d6387b9. Conferidos os pacotes por SHA-256, [CI](https://github.com/anddrad3/voz-do-professor/actions/runs/52566250465), selftest, 32 recursos, duas páginas e contagem pública de 193 no catálogo e 326 no acervo. Às 13h45, o agendador registrou os três trabalhos previstos nesse minuto. O teste social em memória leu o perfil e cinco métricas oficiais sem criar mídia. O Reel mais recente então observado era de 28/12 às 10h01 de Brasília, anterior à troca, com o link legado.

A edição parcial de 8h foi consultada novamente às 11h15 e 14h30. A terceira consulta trouxe quatro notícias. O relatório passou a 330 itens (247 notícias, 80 legislações e 3 editais), e a lista a 196 (116 notícias e 80 legislações). Três itens novos só possuem referência sem texto, impedindo a liberação automática na fila social. A matéria da EBC possui trecho. Não reenviar manualmente. Verificar a entrega real e a nova URL. IFSP indisponível no ensaio dessa tarde. Preservar a origem e o redirecionamento até verificar também as métricas das 19h e a rotação real após 21h.

### 29/12 · 6.6.1 em produção

Código 4fad6e4b2d9d, tag [v6.6.1](https://github.com/anddrad3/voz-do-professor/tree/v6.6.1) sobre 64259033297a. [CI aprovado](https://github.com/anddrad3/voz-do-professor/actions/runs/52576549336). O pacote instalado e o pacote local tiveram o mesmo SHA-256. Autotestes no servidor, verificação de 36 recursos e duas páginas antes de instalar. Troca só de código, sem substituir o banco ou a fila. A API de versões confirmou o commit. O painel respondeu HTTP 200. No portal, conferidos o Radar dividido, o diálogo para visitantes ao adicionar relato e as 196 publicações na seleção editorial de 330 registros. Ver [PORTAL6](PORTAL6.md) para os testes de conta em ambiente isolado.

O agendador registrou edição, fila e consulta social sem erro às 14h30 de Brasília. Às 14h39 a grade do Instagram ainda mostrava o Reel de 28/12 como mais recente. A fila trata no máximo um item por passagem. Sucesso do agendador não prova veiculação. Não forçar a fila. Continuam pendentes a comprovação da entrega com o domínio novo, a coleta de métricas e a segunda cópia automática restaurada. Não remover a origem até concluir essas conferências.

### 30/12 · rotação confirmada e diagnóstico da fila

Cópia das 21h00min04s de 29/12 arquivada sob hostgator-live-20261229 fora do projeto. SHA-256 das duas gerações conferido, inclusive a anterior contra a cópia local de 28/12. Restauração em memória validou 39 tabelas, integridade, MFA, seis relatórios e seis consultas. A comparação com a primeira cópia mostrou sete registros novos e sete entradas adicionais no histórico de publicação. Houve atividade em contas, limites, métricas e configurações. Não reverter por substituição do banco.

check-automation.mjs confirmou a coleta oficial de 29/12 e quatro notícias com fonte. Nenhuma das quatro chegou à Meta. Três tinham apenas metadados. A notícia da EBC tinha trecho de 286 caracteres, abaixo do mínimo de 300 para gerar resumo, e falhou por falta de foto autorizada. Essa foi a única linha elegível à reavaliação no ensaio offline. Duas tentativas históricas incertas permanecem bloqueadas. Código 2 até verificar postagem, legenda e Reel reais. Confirmar ainda recuperação de conta por e-mail. Ver [Instagram](INSTAGRAM.md).

### 30/12 · 6.6.2 instalada às 07h de Brasília

[Versão 2c58fb41cae6](https://github.com/anddrad3/voz-do-professor/tree/v6.6.2), [CI](https://github.com/anddrad3/voz-do-professor/actions/runs/52726896735), reserva de código 4fad6e4b2d9d. 185 testes JS, três Python e selftest aprovados. No cPanel, art-test com GD e photo-test com três novos JPEGs CC0 renderizados em pasta temporária. Nada foi enviado à Meta nos testes. Pacote instalado confirmado por SHA-256, 37 recursos públicos idênticos ao pacote, painel HTTP 200 e API de versões confirmada. Catálogo 196, acervo 330.

Acompanhar o ciclo natural. Só considerar publicado após conferir a mídia na Meta e o link da legenda no novo domínio. A geração das capas no teste não comprova que o Render ou a Meta concluíram uma nova entrega. Não reativar o banco antigo, não apagar a origem, não reprocessar itens incertos.

Às 07h15min01s de Brasília em 30/12, o agendador registrou publish-next e social-refresh com sucesso. O diretório de produção recebeu três fotos de origem e uma capa no mesmo minuto, sem execução manual do publicador. O ensaio de planejamento em memória com a cópia de 29/12 selecionou a matéria sobre os gabaritos da reaplicação do Enem, formato Reel, com link canônico e primeiro horário às 10h. Isso ainda não confirma processamento de vídeo, aceite ou permalink da Meta. As verificações de main e codex/portal-6 do registro 64a313b passaram.

### 6.7.8 · instalação confirmada em 30/12/2026 às 21h42 de Brasília

Matheus aprovou os termos e o pacote. Implantação de código em app-v2, de 2c58fb41cae6 para a6ae1d66c54a. O esquema, CGI, regras do servidor e agendador são iguais. Banco, chaves, mídias e fila permaneceram na geração ativa. Os rascunhos editoriais não entraram no pacote.

- Antes da troca, havia duas gerações de backup cifrado em snapshots, com rotação às 21h. Verificada a presença, sem abrir ou restaurar o banco ativo. O ensaio de restauração desta etapa foi local com dados sintéticos.
- O selftest passou no cPanel. O feed-check encontrou itens de Franca, SP, Câmara, ALEAC, EBC e legislação do Senado. IFSP indisponível. Fontes sem itens não entram como indisponíveis.
- O upgrade.py em modo check confirmou 50 arquivos estáticos entre cópias privadas e públicas e três páginas alteradas. O install verificou a instalação e guardou o pacote anterior. SHA-256 do ativo conferido localmente e no servidor, a485a1071e6769a7c353ea23bbf391e9f05713a8ddf87c46be666625e8b412e8.
- O CGI calcula deployedAt com a data de modificação de went-live. Após confirmar a versão e o hash do pacote, sincronizamos apenas essa data com a de portal.zip. O marcador regular vazio já existia desde o corte de 28/12 às 20h41. Não crie esse marcador durante uma atualização de código. Verifique a data em /api/versions após cada instalação.
- Verificados no domínio o estado deployed e sincronizado, sessão anônima, catálogo com 199 itens, seis registros de concursos, 38 de oportunidades e 184.719 registros na base de escolas. Quantidades observadas nessa consulta não comprovam validade das vagas. A leitura pública retornou artigo e metadados Open Graph. O HTML do painel, os 12 arquivos JS/CSS referidos pela página inicial e pelo painel e o guia em PDF correspondem ao ZIP. A página inicial incorpora conteúdo do catálogo no servidor.
- Às 22h15, heartbeat registrou daily-refresh, publish-next e social-refresh com sucesso. Isso não comprova publicação individual nem fornece permalink da Meta. Não repetir o envio.

**Retorno de código** · cópia privada em runtime/before-2c58fb41cae6-to-a6ae1d66c54a/portal.zip, SHA-256 verificado 279f93f17c8997a810137615d941e254c74832cb57648127bbf3b1341f0880ff. Antes de retornar, preserve os dados novos e o pacote ativo, confira a versão implantada, a compatibilidade de dados e os efeitos dos termos no tratamento de consentimento. Use uma cópia do pacote anterior na pasta privada de recebimento com nome aceito pelo atualizador. Valide selftest, feed-check e check contra a versão ativa de 12 caracteres. Instale apenas após conferir o resultado e repita as verificações públicas e do agendador. Não substitua o SQLite por uma cópia antiga. Se a pasta de preservação de uma troca já existir, interrompa e preserve ambas as gerações separadamente antes de prosseguir.

### 30/12/2026 · revisão do destino antes da retirada

A cópia externa cifrada das 21h, conjunto privado hostgator-live-20261230, passou pela restauração em memória, integridade e chaves estrangeiras. Há 39 tabelas. Nenhum registro publicado continha a URL antiga do Voz no campo de dados. A edição das 08h atualizou quatro registros, incluindo uma notícia, sem gerar resumo novo. A fonte IFSP ficou indisponível e a execução foi parcial. [Três entregas oficiais confirmadas após o corte](INSTAGRAM.md), incluindo um Reel. O proprietário autorizou a retirada antes da validação real de recuperação de senha. O teste de recebimento e a eventual correção continuam pendentes.

A tarefa antiga de consulta ao endpoint de saúde a cada 15 minutos foi removida pelo painel. A lista de tarefas ficou vazia. Não havia serviços adicionais na seção Services. A fila, os agendamentos do cPanel e o Render permanecem independentes.

A configuração do antigo site e da tarefa foi guardada em uma reserva privada cifrada. O site Node 1091094 foi retirado, restando o PHP 1088593 do Ameríndia. Não há bancos MySQL ou PostgreSQL nessa conta. O caminho antigo do Voz, painel e API passam a retornar HTTP 404. Não há encaminhamento. Corrija links externos sob seu controle para usar https://vozdoprofessor.com.br/. Não altere o Ameríndia para recriar a rota.

A reserva privada alwaysdata-voz-retirada-20261230 fica fora do Git e da pasta do projeto. São 26 partes cifradas, com manifesto, guia de recuperação e verificador offline. A conferência reconstruiu em memória o fluxo compactado de 432.718.907 bytes, percorreu 425.148 entradas e validou o conteúdo cifrado das configurações. Conferidos os hashes da cópia congelada, do banco antigo e do código de redirecionamento contra a origem antes da remoção. Não extraia no servidor ativo. O arquivo contém dados históricos exclusivos da origem. Para voltar uma versão do portal atual, siga o procedimento de retorno da HostGator e preserve os dados mais recentes.

### Retirada concluída · 30/12/2026

Após a confirmação do escopo, foi removida somente a pasta exclusiva do Voz, incluindo versões, arquivos de configuração, mídia, bases SQLite e backups antigos da aplicação. Nova conexão confirmou a ausência do diretório e do link. Sem alteração na conta, nos acessos compartilhados ou nas políticas de retenção do provedor.

Conferência após a exclusão às 22h45 de Brasília. Ameríndia retornou HTTP 200 na página inicial, Territórios, Acervo e Sobre. O Voz na HostGator retornou HTTP 200 na página inicial, painel e API de versões, com diagnóstico operacional, 199 itens de catálogo e três publicações no dia. A recuperação de senha por e-mail permanece como teste posterior. Não usar o fluxo antigo de retorno entre provedores.

### Versão 6.8.0

01/01/2027, 12h47 de Brasília. Instalado 65d0b446adac, tag v6.8.0. O SHA-256 do [pacote](CONTA-E-IA.md) conferiu antes e depois no cPanel. O selftest passou na HostGator. A consulta de fontes retornou itens de Franca, Câmara, Acre, EBC e Senado de 2026. IFSP e a consulta do Senado de 2027 ficaram indisponíveis naquele teste. A rotina editorial não mudou.

O ensaio do upgrade.py validou 34 arquivos de recursos entre área pública e privada e duas páginas. A instalação preservou o SQLite, as credenciais e as tarefas. O pacote 6.7.8 está em runtime/before-a6ae1d66c54a-to-65d0b446adac/portal.zip com SHA-256 idêntico ao da versão anterior. Retorno de código requer ensaio com a versão ativa como origem e o pacote anterior conferido como destino. Não substituir o banco.

Após sincronizar a data do marcador vazio went-live, /api/versions confirmou 6.8.0. Início, /painel e /api/health responderam 200. Conferência de SHA-256 dos recursos JS e CSS diretamente referenciados nas páginas (6 e 9 respectivamente). Painel sem enquadramento, sessão anônima sem usuário, dashboard privado 401 e antiga moldura 404. O teste com as credenciais do proprietário cabe ao próprio Matheus.

### Versão 6.8.1

Instalada em 01/01/2027 às 13h07 de Brasília, commit 6f495b9e69df e tag v6.8.1. Ensaios no Plano M e no GitHub aprovados antes da troca. Cópia cifrada em snapshots/conta-ia-f2-final-20270101. A cópia inicial e a recuperação selada da chave foram conferidas em ambiente isolado, fora do repositório, em ~/.codex/private/voz-professor/conta-ia-f2-20270101. Ver [guarda da caixa](ARQUITETURA.md). Não sobrescrever o banco nem substituir a chave com relatos pendentes.

Ensaio de 34 recursos e duas páginas, esquema SQLite sem mudanças. SHA-256 dos pacotes ativo e anterior conferidos após instalação. Código anterior guardado em runtime/before-65d0b446adac-to-6f495b9e69df/portal.zip. A versão pública corresponde ao commit e o início, painel e saúde retornaram 200. Sem sessão, dashboard e fila retornaram 401. O teste isolado de fontes obteve itens de Franca, Câmara, Acre, EBC e Senado de 2026. IFSP e Senado de 2027 indisponíveis no ensaio, como na versão anterior. Nenhuma mudança nas rotinas de publicação.

### Versão 6.8.2

Em 01/01/2027 às 17h47 de Brasília, d50f47c58477, tag v6.8.2. Ensaio de 32 recursos e duas páginas. A versão pública conferiu, início, painel e saúde 200, fila e dashboard anônimos 401. Pacote anterior em runtime/before-6f495b9e69df-to-d50f47c58477/portal.zip. Ambos os SHA-256 conferidos após a troca. Retorno apenas de código pelo mesmo processo de ensaio, sem restaurar banco ou trocar a chave.

A contagem após a instalação confirmou três contas, um envio aprovado, nenhum pendente e nenhum registro público vinculado. Esse resultado também aparece nas cópias prévias de 31/12 e 01/01. A sessão real da gestão expirou após a conferência da 6.8.1. O tratamento de link ausente da 6.8.2 passou em testes automatizados de interface e servidor com dados sintéticos.

### Versão 6.8.3

Em 01/01/2027 às 17h58 de Brasília, 7248747c0505, tag v6.8.3. Cópia cifrada snapshots/conta-ia-f3-20270101 antes da troca, três contas. O backup da fase 3 passou pela verificação de gravação do snapshot no servidor. A restauração em ambiente isolado foi testada na base das fases anteriores. O pacote anterior está em runtime/before-d50f47c58477-to-7248747c0505/portal.zip. Ensaio de 34 recursos e duas páginas, SHA-256 de ambos os pacotes conferido. Antes de reverter, suspender a recuperação, manter banco atualizado e preservar os novos metadados e a chave do serviço de e-mail.

As duas branches passaram no GitHub Actions no commit instalado. No portal, início, painel e saúde 200, dashboard privado 401. Versão e revisão de termos confirmadas. Conferidos o novo link e a primeira etapa no navegador. Duas solicitações de teste sem destinatário real retornaram a mesma mensagem 202, uma por endereço reservado e outra por identificador fictício. Essas respostas não comprovam entrega nem igualdade de tempo para contas existentes. Ver [protocolo de testes](CONTA-E-IA.md).

### Versão 6.8.4

Instalação de 0f9d5fcb2d14, tag v6.8.4, em 01/01/2027 às 22h50 de Brasília. O teste de e-mails simulados cobre remetente, destinatário inválido e os três modelos. O primeiro ensaio local exigiu instalar dependências no ambiente temporário e o teste da mascote falhou uma vez durante a reconexão. Passaram o reteste isolado, os 190 testes completos, recuperação em quatro larguras, Nota 10, os dois fluxos do GitHub Actions e o selftest no Linux da hospedagem. O ensaio de implantação conferiu 32 recursos e duas páginas. A API confirmou a revisão após sincronização do horário de went-live. Início, painel e saúde responderam 200. Dashboard anônimo respondeu 401.

Conferidos os SHA-256 da versão ativa e da cópia privada runtime/before-7248747c0505-to-0f9d5fcb2d14/portal.zip. Para reverter, preservar as gravações posteriores, validar o pacote 6.8.3 e seguir o retorno de código sem substituir o SQLite, chaves ou agendamentos. O endereço de retorno do envio local volta ao padrão do servidor nessa versão. [Entrega e reteste](CONTA-E-IA.md#entrega-na-684).

## 6.8.5

02/01/2027, 04h09 de Brasília. Código [7981006acce5](https://github.com/anddrad3/voz-do-professor/commit/7981006acce5), GitHub Actions na [main](https://github.com/anddrad3/voz-do-professor/actions/runs/53264061416) e na [branch de desenvolvimento](https://github.com/anddrad3/voz-do-professor/actions/runs/53264061396) aprovados. Build limpo com base /, selftest local e Linux da hospedagem, quatro larguras em simulação e oito percursos Chrome com o CGI do pacote. Consulta de fontes com resultados de Franca, Câmara, Acre, EBC e Senado de 2026. IFSP e Senado de 2027 indisponíveis no ensaio. Nenhuma alteração nas fontes ou nos agendamentos.

O atualizador privado conferiu a base de código, 32 recursos e duas páginas. Upgrade de código sem mudança de esquema ou chaves. Versão e deployedAt públicos conferidos. Início, saúde e sessão anônima responderam 200. A tela de recuperação abriu no site em 390, 768, 1366 e 1920 px. Confirmados 46 arquivos JS, CSS, HTML do painel e JSON pelo conteúdo do pacote.

- Pacote ativo com SHA-256 cfe8a61cb1052a019c5fee47e57d2409f406e69a2dd815b397cd9b2d9a6d54c3.
- Anterior preservado em runtime/before-0f9d5fcb2d14-to-7981006acce5/portal.zip com SHA-256 1650c1eeea3228f5c1db8542c6e5ce12c04f4a1c57af08b5c572aa923ba09c08. Para retorno, preservar dados novos, conferir os hashes e usar o procedimento de reversão de código com origem 7981006acce5, sem substituir o SQLite. A 6.8.4 não aplica a espera de 15 minutos a novos pedidos. Revalidar a recuperação e os agendamentos após qualquer reversão.

## 6.9.0

02/01/2027, 09h59 de Brasília. Versão [v6.9.0](https://github.com/anddrad3/voz-do-professor/releases/tag/v6.9.0) no commit a7db4dec052f. CI da [main](https://github.com/anddrad3/voz-do-professor/actions/runs/53300548942) e da [branch do portal](https://github.com/anddrad3/voz-do-professor/actions/runs/53300395944) concluída com sucesso. O instalador conferiu 34 arquivos e duas páginas. Nenhuma troca de banco, chaves, regras do servidor ou agendamentos. O selftest da hospedagem passou. A consulta de fontes não conseguiu obter IFSP nem Senado de 2027. Não alteramos as fontes.

- Pacote instalado vdp-690-a7db4de.zip, SHA-256 92327a9d94a9fd37e4bd03fbd84f7b275e52f11e42a5205e9e2de0019b326571.
- Versão anterior em runtime/before-7981006acce5-to-a7db4dec052f/portal.zip, SHA-256 cfe8a61cb1052a019c5fee47e57d2409f406e69a2dd815b397cd9b2d9a6d54c3. Conferido após a troca. Para reverter, preservar escritas recentes, desativar temporariamente cadastro e sessões, conferir o pacote e usar a reversão de código do Plano M com origem a7db4dec052f. A 6.8.5 não exige configuração de MFA no cadastro e não gerencia dispositivos ou pedidos de substituição. Conciliar os registros de autenticação antes de abrir o acesso. Nunca restaurar um banco antigo sobre os dados atuais.

Conferidos versão, saúde, sessão anônima com secureEnrollment, 46 arquivos públicos por SHA-256 e quatro telas em produção. Nenhum usuário real criado nem e-mail enviado para o teste da fase 4.
