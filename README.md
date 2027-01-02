# Voz do Professor

Portal educacional de Matheus da Silva Andrade. Reúne notícias, legislação, escolas, oportunidades, relatos moderados e indicadores. [Site](https://vozdoprofessor.com.br/) · [Versão instalada](https://vozdoprofessor.com.br/api/versions) · [Histórico](CHANGELOG.md) · [Guia em PDF](public/guias/guia-voz-do-professor.pdf).

## Portal 6.9.0 · acesso com autenticador

No [cadastro](https://vozdoprofessor.com.br/#/perfil/cadastro), confirme o e-mail, informe a região, leia os termos e configure o aplicativo autenticador. Guarde os oito códigos de recuperação fora do celular. Se já tinha conta sem autenticador, entre com sua senha e deixe o campo de código vazio para iniciar a configuração. O acesso à gestão continua separado.

Quem perdeu o telefone pode entrar com um código reserva e trocar o autenticador no perfil. Sem nenhum código, use [Perdi o autenticador](https://vozdoprofessor.com.br/#/perfil/perdi). Confirme o e-mail e repita a confirmação após 72 horas, antes do fim do sétimo dia. Se não reconhece o pedido, use o link de cancelamento enviado para o seu endereço.

Minha Sala de Aula é o espaço dos professores. Na [recuperação de senha](https://vozdoprofessor.com.br/#/perfil/senha), contas antigas começam pelo e-mail cadastrado. O código do e-mail vale por 15 minutos. A troca mantém o autenticador e encerra as sessões. O proprietário acessa a gestão separadamente com autenticador. Consulte [Conta e IA](docs/contexto/CONTA-E-IA.md) para acompanhar as etapas.

A leitura é aberta. Visitantes têm uma consulta inicial à IA quando habilitada. Para continuar, salvar ou enviar relatos, entre na Minha Sala de Aula. O filtro geográfico só atua por escolha explícita e temporária. O município do cadastro é separado das buscas. [Estado das fases e testes](docs/NOTA-10.md) · [Arquitetura](docs/contexto/PORTAL6.md) · [Mapa dos módulos](docs/contexto/INDEX.md).

## Desenvolvimento

Use Node.js 24, npm e Git. Em uma cópia limpa, instale com `npm ci`, compile com `npm run build` e execute `npm run dev`. Abra http://127.0.0.1:5173/. O desenvolvimento usa data/demo-v2.sqlite e exemplos locais. Defina AUTO_SYNC=false para manter os importadores parados. Serviços de e-mail, IA e publicação social dependem de configuração privada. Testes sintéticos dispensam credenciais reais. Nunca reutilize chaves ou banco de produção.

- Execute `npm run check`, `npm test` e `python -m unittest discover -s tests -p "*test*.py"`.
- No PowerShell, use `$env:VITE_BASE_PATH='/'`, depois `npm run build` e `node scripts/test-nota-10.mjs`. Requer Chrome. Defina CHROME_PATH fora do caminho padrão no Windows. TOUCH_RUNS=20 testa vinte aberturas por largura.
- Gere as duas cópias do guia com `python scripts/build-guide.py` e ReportLab. Confira as seis páginas e os links. O formulário de relato é outro arquivo, em public/formularios.
- Consulte [Contas](docs/contexto/CONTAS.md), [dados](docs/contexto/DADOS.md) e [segurança](docs/seguranca.md) antes de alterar sessão, aceite ou dados privados.

## Publicar com segurança

O GitHub verifica o código. A implantação é separada. A HostGator executa Python CGI e SQLite. O Render Free gera os Reels. O Node local é referência para os contratos. O endereço antigo do Voz no Alwaysdata foi desativado. Use os links do domínio oficial. O Ameríndia permanece independente.

1. Exija a revisão dos termos pelo Matheus e aprovação dos testes. Com Git limpo, VITE_BASE_PATH=/ e Python com cryptography e SQLite, rode `node scripts/version.mjs`, depois `npx --no-install vite build --outDir tmp/hostgator/root-portal`. Reserve o diretório anterior fora dessa saída antes da compilação.
2. Execute `node hosting/plan-m/package.mjs --site`, `python tmp/hostgator/portal-check.zip selftest` e `node hosting/plan-m/check-backup.mjs`. Confira fontes com feed-check no ambiente autorizado. O ZIP não contém o banco. Verifique SHA-256 local e remoto.
3. Siga [implantação, cópia e retorno](docs/contexto/MIGRACAO-HOSTGATOR.md). Guarde backup privado válido e confira a versão ativa. Envie só o pacote de código para a área privada. Rode o atualizador autorizado em modo check antes de install. Não troque SQLite, chaves, fila ou mídia. Confirme /api/versions, página pública, leitura sem JS, conta, painel e agendamentos depois da instalação.

## Conta, conteúdo e privacidade

O usuário aceita os termos vigentes no cadastro. Contas antigas continuam acessíveis. O aceite é verificado no servidor para contagem, com proteção adicional de DNT e GPC. Favoritos e perfil pertencem à conta. A foto é recortada no navegador. Os relatos seguem cifrados para moderação. O [formulário editável](public/formularios/voz-do-professor.pdf) é opcional. No envio por e-mail o remetente é conhecido pelo destinatário.

O [painel do proprietário](https://vozdoprofessor.com.br/painel) exige senha e segundo fator. Não há atalho público. Em Comunidade, a gestão lê os envios individualmente. Consulte o [guia de moderação](docs/contexto/ARQUITETURA.md) para preparar a chave privada antes do primeiro envio. Não compartilhe credenciais, códigos ou frases. O orçamento vigente e as integrações não mudaram nesta edição.

Autoria e desenvolvimento de Matheus da Silva Andrade, mestrando em Planejamento e Análise de Políticas Públicas na Unesp, câmpus de Franca. Orientação do Prof. Dr. Genaro Alvarenga Fonseca.

Geolocalização aproximada: base aberta [Municípios Brasileiros, Kelvin S. do Prado](https://github.com/kelvins/municipios-brasileiros), licença MIT preservada em `public/data/LICENSE-municipios.txt`. A sede mais próxima é calculada no navegador, sem transmissão de coordenadas.

## Marco anterior · Atualização Japonesa · 5.0.0-japonesa.17

[Portal](https://vozdoprofessor.com.br/) · [Minha Sala de Aula](https://vozdoprofessor.com.br/#/perfil) · [Versão histórica](https://github.com/anddrad3/voz-do-professor/tree/v5.0.0-japonesa.17)

O portal reúne notícias, direitos, concursos e relatos de professores. A leitura continua aberta. Crie uma conta na Minha Sala de Aula para pesquisar com IA, salvar conteúdos no cofre cifrado e enviar relatos para moderação. A confirmação do cadastro e a recuperação de senha usam códigos por e-mail.

Em 16/12/2026, o Alwaysdata passou da 4.3.0 à Atualização Japonesa. O assistente, o hub acadêmico, o acervo, o mapa de conhecimento e a análise de impacto foram habilitados. O painel do proprietário mantém autenticação separada.

[Relatório comparativo em PDF](docs/reports/Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf) · [Versão editável](docs/reports/ATUALIZACAO_JAPONESA_ANTES_E_DEPOIS.md) · [Plano e testes](docs/ATUALIZACAO_JAPONESA.md) · [Contas](docs/contexto/CONTAS.md) · [Restauração](docs/ROLLBACK.md)

## Histórico das versões anteriores

Site publicado: [Voz do Professor](https://vozdoprofessor.com.br/).

Plataforma de informação docente com cards adaptativos, temas claro/escuro, catálogo público e administração privada. Versão 3: **sem contas de visitantes, sem upload e sem coleta de relatos ou respostas no servidor**.

## Versão 3.6

Portal e gestão redesenhados, com navegação inferior própria no painel mobile. Catálogo de 24 cards por página, cache, compressão, logo otimizada e módulos carregados sob demanda. O acervo é preservado. Painel e Estatísticas para Nerds compartilham o manifesto real de build/deploy e mostram divergências.

Orçamento reservado deste projeto: até R$ 5/mês, adicional ao teto acumulado anterior, com contabilização conservadora. Instagram Automático usa templates locais, fila persistente e somente conteúdo posterior à ativação. Fotos autorizadas acompanham os posts com crédito. A conta foi convertida para Criador; a conexão oficial ainda depende do cadastro e autorização no Meta for Developers. Veja [operação, testes e limites da versão 3.6](docs/release-3.6.md).

## Versão 3.5

Radar de Escolas reativado com 184.719 estabelecimentos de educação no Brasil, em base CNPJ fornecida pelo responsável. Busca paginada por cidade, estado ou país; preenchimento por CEP ou localização aproximada. Somente nome, telefone, e-mail e endereço são exibidos. Veja [importação, fontes e limites](docs/escolas.md).

## Versão 3.4

No celular, a navegação usa uma barra inferior no estilo de aplicativos: Notícias, Vagas, Concursos, Relatos e Mais. O painel Mais reúne as demais áreas, respeita as ferramentas habilitadas e tem fechamento acessível. Minha Sala de Aula permanece no cabeçalho. A navegação por pílulas continua no computador.

## Versão 3.3.1

O controle Menu mantém posição e tamanho ao abrir e recolher. O histórico público se chama Estatísticas para Nerds; o histórico completo do proprietário usa cards em cascata. Navegação e retorno têm transições de saída e entrada, com ampliação suave ao passar o mouse e respeito a movimento reduzido.

## Versão 3.3

Menu compacto com rolagem circular e cabeçalho menor, preservando a logo. Entrada em Direitos e Notícias, aceite local dos termos no primeiro clique e filtros de IA recolhíveis. Minha Sala de Aula fica no cabeçalho; guia, termos e o histórico resumido ficam em Transparência. O editor de foto permite arrastar, ampliar e recortar. O painel privado inclui os 66 requisitos originais e explica mudanças de escopo. Fotos de relatos são anexadas por e-mail, conforme o PDF. Veja [segurança e limites](docs/seguranca.md).

## Versão 3.2

Relatórios estatísticos em PDF respeitam período, estado e categoria, sem nova consulta à IA. A leitura interna usa cards em cascata; menu, tema e demais ferramentas têm controles agrupados no painel. Visitantes personalizam nome/foto somente no navegador; o perfil do proprietário permanece privado no servidor. Termos e histórico de versões ficam disponíveis no site. As três confirmações são obrigatórias para consultar a IA; a mudança na contribuição estatística em 29/10/2026 está documentada nos gráficos e no guia.
