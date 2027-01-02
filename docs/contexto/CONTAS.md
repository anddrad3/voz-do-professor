# Contas e moderação na Atualização Japonesa

Na 6.9.0, [cadastro e recuperação do autenticador](CONTA-E-IA.md#fase-4--cadastro-com-autenticador) usam o CGI. O cliente seleciona member-onboarding.js pela capacidade secureEnrollment e mantém o formulário anterior na referência Node. O link de cancelamento usa fragmento removido antes da navegação e exige um POST explícito. Nenhuma chave vai ao gerador de QR externo. Use scripts/recovery/browser-684.py --phase4 com o pacote --site para testar no Chrome com banco descartável e entrega simulada.

Na 6.8.0 a Sala não inclui painel nem vínculo de proprietário. A gestão mantém endereço e segundo fator próprios. [Separação e referência de dados](CONTA-E-IA.md). A entrega em produção usa sendmail na HostGator. Os trechos sobre SMTP da hospedagem antiga são históricos.

No Portal 6.7 o cadastro exige código de e-mail, senha, município e UF válidos ou Exterior e aceite explícito da versão de shared/terms.js. O menu da conta abre por toque, foco ou mouse. O autenticador recebe QR local, link para o aplicativo ou chave manual. O navegador recorta a foto a 512 px e o usuário pode desfazer a remoção até salvar. Não invalidar imagens existentes.

As tabelas anteriores são preservadas. A chave registration-city no conjunto de metadados é mantida por conta, separada do cofre. Nunca usar a cidade para escolher conteúdos. A primeira consulta visitante à IA é uma exceção controlada. Depois é necessário entrar. Ver [validação](../NOTA-10.md).

## Referência Node e histórico da versão 5

- `member-store.js` acrescenta tabelas sem reescrever o legado. A identidade de sessão restringe SQL por proprietário. SQLite não oferece RLS nativo. Para reverter, desligar módulos, preservar separadamente o SQLite atual com os dados novos e seguir [ROLLBACK](../ROLLBACK.md). Não apagar tabelas.
- `member-auth.js` mantém contas separadas da gestão. Identificador, scrypt, sessão HttpOnly de até oito horas com expiração por inatividade em 15 min, limites persistentes, novas contas exigem confirmação por e-mail. A recuperação revoga sessões e preserva o segundo fator. Códigos antigos ficam restritos às contas legadas sem e-mail.
- `member-mfa.js` usa TOTP opcional, bloqueia reutilização e protege segredos com AES-GCM. Provisionar MEMBER_MFA_KEY_PATH fora do site com 32 bytes aleatórios, permissões restritas e cópia de recuperação protegida antes de ativar. Não substituir se já existir. Sem a chave, configuração de MFA indisponível. MFA da gestão web segue obrigatório e separado.
- `shared/private-vault.js` encapsula uma chave efêmera ECDH P-256 por item, HKDF-SHA256 e AES-256-GCM com contexto autenticado. A chave privada fica cifrada sob frase exclusiva via PBKDF2 de 600 mil iterações. Perder a frase impossibilita recuperar os dados. O servidor ainda conhece identificador, estado, datas, tamanhos e metadados. Um cliente ou servidor que distribua JavaScript comprometido pode capturar dados durante o uso.
- `community.js` encaminha até três relatos por conta em 24 horas. A [moderação da 6.8.1](ARQUITETURA.md) valida o conteúdo no servidor e publica o original aprovado. O envelope é descartado na decisão. A retirada despublica e impede republicar o registro. Revisões internas, backups e cópias externas podem persistir. Não há uploads no formulário.
- Testar com `node --test tests/members.test.js tests/agent.test.js`. Sem chaves reais, sem requisições pagas. Antes de cada nova versão, repetir a revisão de cotas, restauração, privacidade e interface.

## Interface de teste
A prévia japonesa.2 usa `src/modules/member-{profile,client,submissions}.js`, `community-admin.js` e `community.css`. O proprietário trabalha em Comunidade no painel. O professor entra pela Minha Sala de Aula. O envio independe da frase do cofre pessoal. O PDF continua disponível para solicitações, correção e fotos por e-mail. O formulário web adapta os campos do PDF, acrescentando título, cidade e UF opcionais para localização (título obrigatório), até 12 mil caracteres no corpo e as mesmas 50 categorias.

A migração de voz-local-v2 é voluntária e só é oferecida para cofre vazio. Desde a prévia .7, vault-snapshot.js conserva também as cópias de notícias, legislação e oportunidades. Relatos e pesquisas guardam apenas identificadores para nova consulta. A migração exige confirmação e confere a revisão, o titular e a igualdade do conteúdo recuperado antes de descartar a entrada antiga. Se a leitura falhar, a cota for excedida ou o armazenamento mudar, o original é mantido. Desconectar a conta limpa dados da sessão e mantém o aceite do aparelho e a ordem da navegação. Temas, ordem da barra, aceite do navegador e preferências visuais são locais. Limite de 90 mil bytes por item cifrado antes da cifra, com compressão de conjuntos grandes, até 512 mil caracteres de envelope por conta. Novos cadastros, envios e escritas de cofre param aos 24 MiB para dar margem à rotina de backup de 32 MiB. Monitorar crescimento total antes da implantação.

Após build com VITE_BASE_PATH=/voz-do-professor/, defina PLAYWRIGHT_ENTRY para o index.mjs de playwright-core instalado fora do runtime e CHROME_PATH para o executável local. Execute `node scripts/test-community.mjs`. Usa apenas banco em memória, portas locais, credenciais de teste aleatórias e bloqueia conexões externas do navegador. Não reutilizar as telas com dados de teste como métricas reais.

Validar a implantação também com `node --test tests/https-japonesa.test.js` antes da homologação. Este ensaio de contrato usa um servidor isolado. O teste de interface gera capturas de formulários vazios em tmp/japonesa/browser. Somente imagens conferidas e sem dados privados podem ser usadas no comparativo.

Para preservar os relatos em análise, siga o guia de moderação. Sem a chave privada eles ficam irrecuperáveis.

## Recuperação de acesso · 6.8.3 na HostGator

A API em hosting/plan-m/recovery.py aceita apenas POST com origem do portal. O cliente member-recovery.js mantém o protocolo temporário em memória. O servidor gira o comprovante de cada etapa e guarda a impressão do comprovante, HMAC do código e endereço cifrado. Uma nova emissão invalida o código anterior e o prazo total é de 15 minutos. Há cinco tentativas por etapa, além de limites por rede, conta e entrada. Resposta inicial uniforme com tempo mínimo de 1,25 s. O sendmail da hospedagem é síncrono e pode ultrapassar esse tempo. Não assumir igualdade exata de latências. Se o envio inicial falhar, a autorização expira sem revelar se existe conta.

O cadastro verificado e a troca de senha guardam o endereço em metadata sob mail-v2 por membro, com AES-GCM, nonce aleatório, chave derivada com separação de finalidade e contexto por conta. Manter o segredo do serviço de e-mail junto às cópias privadas de recuperação. Não substituí-lo sem migrar as assinaturas e os endereços cifrados primeiro. Para as contas antigas, a busca por e-mail testa a assinatura conjunta já existente, sem recuperar o endereço anterior a partir dela. Se mais de uma conta antiga compartilha o endereço, não há seleção automática. Não registrar novos endereços duplicados. A rotina custa uma comparação por conta na pesquisa por e-mail. Avaliar índice privado antes de aumentar o volume.

Ao alterar a senha, as sessões são revogadas, o segundo fator previamente configurado permanece e o portal tenta enviar um alerta. Se o aviso falhar, a interface informa que a troca foi concluída. A gestão usa outro fluxo. Em reversão anterior à 6.8.3 suspender a recuperação até garantir uma versão compatível com a exigência do segundo fator.

## E-mail e senhas · .13 · histórico Node
- Cadastro e recuperação exigem identificador e endereço. O servidor guarda HMAC do par com chave privada independente. O código numérico de 8 dígitos dura 10 minutos, aceita cinco tentativas e é consumido uma vez. Limites por endereço, identificador, rede e serviço. Sem SMTP, cadastro e recuperação falham de forma explícita, login continua disponível. O administrador usa fluxo separado.
- Configuração privada no servidor: MEMBER_MAIL_FROM (Gmail), MEMBER_MAIL_APP_PASSWORD (senha de app exclusiva com verificação em duas etapas), MEMBER_MAIL_KEY (chave independente de alta entropia com ao menos 32 caracteres, guardar junto ao backup protegido). Não trocar a chave sem plano de recadastramento. SMTP TLS 465. Sem cobrança contratada pelo portal. Confirmar elegibilidade e testar entrega antes de ativar. https://support.google.com/accounts/answer/185833
- Senha nova de 8 a 128 caracteres com maiúscula, minúscula, algarismo e símbolo. Sugestão aleatória local de 18 caracteres. A frase privada do cofre não é recuperável pelo e-mail.
- Testes em tests/password-mail.test.js e scripts/test-community.mjs com transporte em memória. Busca em src/modules/header-search.js, sem diálogo.

## Remetente da hospedagem · .17

O modo explícito MEMBER_MAIL_PROVIDER=alwaysdata usa MEMBER_MAIL_FROM da própria conta em alwaysdata.net e TLS 465 no SMTP correspondente, sem transmitir senha do Gmail. Requer a mesma MEMBER_MAIL_KEY privada em cada release posterior. O modo Gmail permanece disponível para outras implantações. O provedor pode limitar entregas. Testar na própria caixa com códigos de uso único em ambiente isolado antes de ativar. [Documentação do SMTP](https://help.alwaysdata.com/en/docs/emails/use-an-email-address/).
