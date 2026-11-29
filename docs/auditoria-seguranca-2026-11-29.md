# Revisão de segurança — Voz do Professor 3.7.0

Data: 29/11/2026. Escopo: código do portal e gestão, SQLite, integrações Gemini/Instagram e pipeline GitHub Actions. Testes ofensivos reproduzíveis usam bancos e servidores locais descartáveis; a produção recebe verificações limitadas, sem força bruta ou exploração destrutiva. Não é certificação, pentest independente ou garantia de ausência de vulnerabilidades.

## Achados corrigidos

1. **CI sem build anterior ao teste HTTP:** o teste da página administrativa recebia 404 em checkout limpo. A compilação agora antecede os testes; a descoberta Python foi corrigida para incluir `test_school_import.py`. Actions diretas fixadas por SHA e credenciais de checkout não persistidas.
2. **Avatar validado apenas por assinatura de arquivo:** JPEG falso podia passar pela validação superficial. O endpoint administrativo agora exige decodificação real, limita pixels, redimensiona e recodifica com Sharp, descartando metadados. SVG, arquivo truncado e dados arbitrários são rejeitados antes de gravar.
3. **Separação de instruções da IA:** adicionada `systemInstruction` explícita sobre dados externos não confiáveis. Complementa esquemas estritos, temas limitados, fontes fixas, ausência de ferramentas de escrita e orçamento reservado pelo servidor. Não se afirma que um prompt, isoladamente, elimine prompt injection.
4. **Recuperação de dados:** cópias consistentes via SQLite Backup API, comprimidas e cifradas com X25519 efêmero, HKDF-SHA256 e AES-256-GCM autenticado. Apenas chave pública na hospedagem. Duas cópias rotativas, verificação horária e intervalo mínimo de 24 horas entre cópias. Limite de banco de 32 MiB para evitar pressão de memória no plano atual. Falha preserva cópia anterior e fica visível na gestão. Banco ativo com permissão 0600.
5. **Novo contador de entradas:** schema fechado, enumeração de origens, origem HTTP validada, JSON limitado a 1 KiB, rate limit e retenção de 24 meses. Não recebe URL, identificador de clique, texto livre, GPS ou perfil. Respeita aceite dos termos e DNT/GPC no cliente. Contagem agregada não é antifraude infalível: bots podem simular entradas dentro dos limites.

## Matriz de controles e retestes

| Superfície solicitada | Controle / evidência |
| --- | --- |
| Acesso indevido ao admin | Middleware obrigatório em todas as rotas de gestão; sem sessão retorna 403. Segredos e dados da gestão não integram o bundle público. |
| IDOR / BOLA | Leitura pública restringe a `published`, ferramentas habilitadas e registros não demonstrativos. Rascunhos e histórico privado retornam 404; alteração exige proprietário autenticado. Testes `security-audit`, `api` e `admin-web`. |
| Escalação de privilégios / mass assignment | Há um único proprietário, sem contas de visitantes. Schemas `.strict()` rejeitam campos como senha, papel ou orçamento em perfil/consulta. Identidade vem da sessão, nunca do corpo do pedido. |
| Falhas de autenticação / MFA | Senha derivada com scrypt e sal; TOTP, proteção contra replay, códigos de recuperação em hash, limitação persistente de tentativas, cookies HttpOnly/Secure/SameSite, CSRF, limite absoluto de 8h e inatividade configurável. Retestes `admin-web`, `admin-idle`. |
| Chaves de API | Apenas configuração privada do servidor; chamadas do visitante não recebem chaves. Arquivo Instagram fora do diretório servido; modelo recebe conteúdo, não configuração/segredos. Verificação de arquivos rastreados e assets. |
| Manipulação de preços / gastos | Visitante não escolhe preço, modelo, limite monetário ou ferramenta do provedor. Reserva de custo conservadora no SQLite antes da chamada, limites de concorrência/conexão e orçamento mensal. Testes `ai`, `redesign`. |
| Pedidos, pagamentos falsos e cupons | Não existem checkout, pedidos, endpoints de pagamento ou cupons. Rotas de exemplo retornam 404. Não se criaram funcionalidades comerciais para simular proteção. |
| Prompt injection | Separação de instruções; entrada validada e limitada; catálogo resume somente fontes escolhidas; resposta diária não pode alterar IDs/fontes fora da seleção nem definir configurações. Busca individual só tem ferramenta de busca, sem shell, SQL, e-mail ou administração. Conteúdo factual ainda requer conferência na fonte. |
| XSS | Texto escapado, subconjunto seguro de Markdown, URLs restritas, CSP com scripts de mesma origem, sem interpretação de HTML bruto da IA. Testes `ai-text` e `security-audit`. |
| SQL injection | Consultas parametrizadas; identificadores de coluna/ordem provenientes de listas internas. Tentativas de manipular ID não retornam registros nem alteram tabelas. |
| Uploads maliciosos | Sem upload de visitantes; relatos enviados por e-mail. Avatar administrativo exige autenticação, limite JSON e recodificação de imagem. Mídia de notícia apenas de origens integradas e com nomes calculados. |
| Vazamento de .env / banco | Lista explícita de assets públicos, bloqueio de dotfiles, banco fora do diretório servido. Probes `.env`, `.git`, `.sqlite`, código do servidor e mapas retornam 404. Teste inclui arquivo privado colocado acidentalmente na pasta de build. |
| SSRF / consumo de APIs | URLs de coleta definidas em código, redirects recusados, tempos e tamanhos limitados; campos de consulta não viram URLs de fetch arbitrário. Filtros não aceitam GPS nem campos extras. |
| Rate limiting / disponibilidade | Limites de login, gestão, consultas, estatísticas e contagem de entradas; JSON e respostas externas limitados; timeouts HTTP; limite global financeiro. Não substitui mitigação de DDoS na hospedagem. |
| RLS | SQLite não possui políticas RLS nativas como PostgreSQL. O equivalente necessário nesta aplicação de proprietário único é a autorização central no backend e o predicado de publicação em cada leitura pública. Não há acesso direto de clientes ao banco. |
| Criptografia | HTTPS protege transporte; backups têm cifragem híbrida com curva elíptica e chave privada externa. O banco ativo e segredos necessários ao serviço precisam ser legíveis pelo processo autorizado. Não se declara E2EE do portal ou do e-mail. Comprometimento total do servidor continua sendo risco. |

## Evidência reproduzível

Executar `npm ci`, `npm run check`, `npm run build`, `npm test`, `python3 -m unittest discover -s tests -p '*test*.py'` e `npm audit --omit=dev --audit-level=high`. A suíte nova verifica chave incorreta e adulteração do backup, avatar falso, acesso sem sessão, rascunhos por ID, SQLi, arquivos privados, limites/validação do contador e ordem móvel. Testes existentes cobrem TOTP/replay, CSRF, expiração, orçamento, XSS e proteção contra republicação no Instagram.

Resultado do audit de dependências de produção em 29/11/2026: nenhuma vulnerabilidade conhecida reportada pelo npm. Isso é uma fotografia do catálogo do provedor, não prova de segurança absoluta.

## Recuperação e limites operacionais

`BACKUP_RECIPIENT_PATH` aponta à chave pública X25519; `ENCRYPTED_BACKUP_DIR` à pasta privada das duas cópias. A chave privada permanece no computador do proprietário e deve ter cópia segura fora desse computador. O painel mostra sucesso/falha da última cópia. Para recuperar **localmente, sem substituir banco ativo**:

```sh
node scripts/decrypt-backup.mjs latest.sqlite.gz.enc chave-privada.pem recuperado.sqlite
```

O comando recusa sobrescrever destino existente e verifica assinatura SQLite após autenticar e descomprimir. A cópia inclui o SQLite da aplicação, não a base separada de escolas, fotos, `.env` ou credenciais externas. Backups legados anteriores não foram apagados ou convertidos automaticamente; continuam privados na hospedagem e sujeitos aos controles do provedor. Rotacionar chaves exige preservar as chaves privadas das cópias antigas.

Automação Instagram depende de disponibilidade da hospedagem/API, autorização válida e conteúdo novo elegível. Não garante publicação diária quando faltam fontes/conteúdo, orçamento ou conectividade. Não foram ampliados limites ou religados serviços pagos.

## Referências

- [OWASP Top 10:2025](https://top10.owasp.org/2025/) e [OWASP API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).
- [Checklist de API do repositório indicado pelo proprietário](https://github.com/mukul975/Anthropic-Cybersecurity-Skills/blob/main/skills/testing-api-security-with-owasp-top-10/SKILL.md) e [referência sobre prompt injection indireto](https://github.com/mukul975/Anthropic-Cybersecurity-Skills/blob/main/skills/detecting-indirect-prompt-injection/SKILL.md). Projeto comunitário independente; usado como referência de revisão, sem executar suas ferramentas de exploração ou instalar agentes.
- [Node.js Crypto](https://nodejs.org/api/crypto.html) e [SQLite Online Backup API](https://sqlite.org/backup.html).
