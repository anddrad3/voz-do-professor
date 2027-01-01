# Revisão defensiva da Atualização Japonesa

Na 6.8.1 a leitura autorizada de relatos ocorre no servidor. A chave, a auditoria das decisões e o procedimento de troca estão no [guia de moderação](contexto/ARQUITETURA.md). As descrições das prévias abaixo são históricas.

Escopo da prévia japonesa.2. Leitura do código, testes de contrato em SQLite isolado e fluxo em Chrome local. Não é certificação nem teste contra o serviço público. Guias de referência usados para organizar controles e retestes: [OWASP Top 10 2025](https://owasp.org/Top10/2025/), [autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [injeção de instruções](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) e [coleção indicada pelo proprietário](https://github.com/mukul975/Anthropic-Cybersecurity-Skills). Nenhuma ferramenta de terceiros dessa coleção foi instalada.

| Área | Verificação e resultado | Limite ou ação pendente |
|---|---|---|
| A01 / IDOR, BOLA e privilégios | A identidade vem da sessão. Testes de duas contas recusam leitura, alteração e retirada alheias, papel adicional e acesso à gestão. Proteção de republicação após retirada. | Isolamento implementado nas consultas da aplicação. Não há RLS nativo. Repetir para cada novo tipo de recurso. |
| A02 / configuração, .env e chaves | Lista de arquivos públicos, pasta privada separada, caminhos privados ausentes no servidor de teste. Artefatos sensíveis fora do Git. | Revalidar permissões no host antes de ativar, sem imprimir segredos. |
| A03 / cadeia de fornecimento | npm audit --omit=dev sem vulnerabilidades conhecidas nesta execução. Nenhuma dependência de produção nova. | Não cobre código próprio nem toda a cadeia de build. |
| A04 / criptografia e banco | Cofre e envio com ECDH P-256, HKDF e AES-GCM. Outra chave, contexto, frase e adulteração recusados em testes. Backup X25519 independente. | Banco e metadados não são cifrados ponta a ponta. A IA recebe o conteúdo consentido, a publicação é aberta. Guardar frases e cópias protegidas das chaves. |
| A05 / SQL, XSS e IA | Parâmetros vinculados, schemas estritos, texto escapado, iframe isolado para sugestões. Recuperação exclui relatos, privados e demos. Modelo sem ferramentas de escrita. | Injeção de instruções e erros de geração são riscos residuais. Revisar fontes e qualquer integração futura. |
| A06 / abuso e desenho | Cotas de cadastro, tentativas, volume por conta e limite de gastos persistente de IA. Cadastro separado da gestão. Ensaios de orçamento sem rede. | Não há pedidos, preços comerciais, cupons ou pagamentos no portal. Casos de fraude financeira não aplicáveis. Não alterar faturamento externo. |
| A07 / autenticação | Origem, CSRF, expiração, senha scrypt, TOTP com proteção contra repetição, recuperação única e bloqueio com revogação testados. | MFA do membro opcional e requer chave privada de servidor. MFA da gestão web obrigatório. Revisar recuperação e prazo em dispositivos compartilhados. |
| A08 / integridade e uploads | Não há envio de anexos no formulário. Aprovação só aceita campos de relato. Alterações extras e categorias inválidas recusadas. O avatar da gestão passa por recodificação. | Verificar futuros anexos separadamente. Publicação depende da revisão humana. |
| A09 / registro | Eventos de conta e status administrativos sem senhas nem corpo dos relatos. Contagem agregada de usuários ativos por sessão, bloqueados e MFA. | Limpeza oportunista. Falta monitoramento externo e documentação de atendimento a incidentes. |
| A10 / exceções | Corrigido erro da caixa ainda não criada. Repetidos cadastro, leitura após recarga, moderação, retirada e logout. | Ensaio adicional na prévia .6 com cofre de teste descrito abaixo. Falta ensaio completo em staging. |

## Evidências
126 testes Node e 3 Python passaram. Build da subpasta, verificação de sintaxe e fluxo local em Chrome passaram. Páginas de acesso a 390 e 1280 px, cofre em 390 e moderação em 1280 sem transbordamento horizontal. Não foram medidos ganhos de desempenho nem testadas credenciais reais da Meta ou Google. A revisão final permanece aberta. Consulte [contas](contexto/CONTAS.md) e [agente](contexto/AGENTE.md).

## Ampliação na prévia japonesa.6
A regressão foi ampliada para 130 testes Node. Em banco efêmero foi gerado um snapshot consistente com um item cifrado. O banco original recebeu outra versão. A cópia foi decifrada em outro arquivo, reaberta e validada com integridade e chaves estrangeiras. O cofre recuperado continha o primeiro item, enquanto o original preservou o segundo. O teste não toca a produção.

No Chrome a mensagem de salvamento interceptava cliques em Enviar para revisão. A correção de pointer-events foi validada por nova execução completa com cadastro, envio, aprovação e retirada de perfil acadêmico e relato. A revisão das fichas rejeita campos extras, origens não autorizadas, modificações de outros titulares e URLs que não sejam HTTPS. São links externos revisados manualmente, não garantia de segurança do destino. O agente exclui perfis acadêmicos e material não publicado, e verifica novamente o contexto público ao concluir a geração.

## Migração e isolamento na prévia .7

133 testes Node, 3 Python, build da subpasta e check passaram. Auditoria de dependências de produção sem alertas nessa execução. Chrome isolado confirmou rejeição de 101 favoritos sem apagar o armazenamento, importação de notícia ausente no catálogo, manutenção do cartão após salvar o perfil e recarregar, ocultação de relato retirado e ausência dos itens e da cidade ao criar outra conta no mesmo navegador. O primeiro ensaio da segunda conta encontrou reapresentação dos termos ao sair. A correção separa limpeza da sessão e limpeza do dispositivo. Reteste passou.

### Ensaio HTTPS separado · 16/12/2026

`node --test tests/https-japonesa.test.js` usa OpenSSL (no Windows aceita o binário do Git), certificado efêmero com verificação TLS no cliente, 127.0.0.1, SQLite em memória e origens distintas das reais. O modo de produção fica restrito ao processo de teste. A chave de MFA é temporária e a chave TLS só circula em memória. Nenhuma conta ou integração de produção participa.

Cobertura adicional de ativação, rotação da sessão, exigência de segundo fator nos dois papéis, escopos de cookies Secure/HttpOnly/SameSite, ausência de cache, HSTS e expiração simulada após 15 min. 134 testes Node e 3 Python passaram no total. O ensaio não comprova configuração do proxy reverso ou certificados públicos no Alwaysdata.

## Verificação da candidata .16

Ensaio em 16/12/2026 com 139 testes Node, 3 Python e npm audit das dependências de produção sem avisos na execução. Abertura isolada da cópia mais recente com hashes das linhas das 20 tabelas legadas idênticos. Não é atestado de segurança. Os controles comerciais de preços, pedidos, cartões e cupons continuam fora do domínio do produto.

- E-mail confirmado com código temporário no cadastro e na troca de senha. Transporte simulado nos testes. A redefinição invalida sessões sem remover o MFA de contas cadastradas com e-mail. O retorno da solicitação de recuperação é genérico. Consulte [configuração](contexto/CONTAS.md). Referência [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- Testes de anexos cobrem revisão, bloqueio de visualização pendente, retirada, limite de formato e entrega de cópia regenerada. Não exibir documento original ativo. A página do leitor não envia o arquivo para a IA. O consentimento só permite compartilhar uma seleção. OCR não equivale à autenticação de um documento.
- Após build, executar node scripts/test-reader.mjs, node scripts/test-matrix.mjs e node scripts/test-community.mjs com CHROME_PATH e PLAYWRIGHT_ENTRY apontando para Chrome e node_modules/playwright-core/index.mjs. Instalar Firefox e WebKit pelo CLI do Playwright para a matriz. O teste usa origens de loopback. Axe-core inspeciona o conteúdo principal no Chromium. Não substitui leitores de tela e aparelhos reais.
- Após correções nos rótulos do SVG e na medição das barras, a matriz local passou em Chrome, Firefox e WebKit, em 390 e 1280 px. Seguem necessários homologação no host, confirmação do SMTP e validação com tecnologias assistivas.

### Resposta a incidentes
1. Registrar horário, módulos, alteração e impacto observado sem códigos, senhas ou dados pessoais. Interromper a função afetada nas flags e pausar publicações se a fila estiver incerta.
2. Preservar evidências e nova cópia consistente protegida pelo processo HTTP. Conferir registros agregados e validade das sessões. Não exportar bancos para Git.
3. Revogar credenciais afetadas junto ao provedor, invalidar sessões comprometidas e revisar autorizações. Preservar cópia protegida das chaves de decifração antes de substituí-las. A chave HMAC de e-mail não pode ser substituída sem coordenar novo vínculo.
4. Validar a correção em cópia isolada, conferir integridade, testar autenticação e reconciliar fila e custos. Retomar um módulo de cada vez. Registrar o resultado e avaliar as comunicações cabíveis com o responsável.

A jornada completa de troca de senha encontrou HTTP 429 ao carregar os relatos depois de abrir o cofre. Leituras GET com sessão válida agora têm 90 requisições por minuto por titular, separadas das escritas e das requisições anônimas por conexão. O identificador vem da sessão verificada no servidor. Mantidas as cotas específicas de cadastro, login, envio, código e redefinição.
