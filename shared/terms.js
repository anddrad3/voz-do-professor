export const TERMS_VERSION = '2027-01-02.1';
export const MODERATION_NOTICE =
  'O relato é cifrado no seu dispositivo e permanece cifrado no banco durante a análise. Depois de entrar com o autenticador, a gestão autorizada pode ler o texto com uma chave protegida no servidor. Registramos quem abriu, aprovou ou recusou o envio e quando, sem copiar o texto no registro de acesso. A gestão pode associar o envio à conta. O anonimato vale para a publicação. Após a aprovação, o texto fica público.';
export const TERMS = [
  [
    'Localidade do cadastro',
    'No cadastro, escolha seu estado e sua cidade ou indique que mora fora do Brasil. A localidade fica vinculada à conta, separada dos filtros. Usamos esse dado somente para conhecer a distribuição geográfica das contas ativas. As estatísticas mostram totais. Localidades com menos de cinco contas aparecem juntas em Outras. Você pode atualizar o dado no perfil. Contas anteriores podem continuar usando o portal sem preencher esse campo.',
  ],
  [
    'Conteúdo e privacidade',
    'A localidade cadastrada não altera notícias, leis, vagas, escolas, sugestões ou resultados. Ela não é enviada automaticamente à IA. Para pesquisar por região, informe um lugar naquela consulta. A leitura é aberta. A contagem de visitas exige uma sessão com o aceite da versão atual destes termos.',
  ],
  ['Autenticador e aparelhos de confiança','Para criar uma conta, confirme o e-mail e configure o autenticador. Cadastros incompletos expiram em 24 horas. Os oito códigos de recuperação são exibidos uma vez e guardamos apenas suas assinaturas. Se você escolher confiar neste aparelho, usaremos um cookie por até 30 dias e você poderá revogar o acesso no perfil. Se perder o autenticador e os códigos, poderá solicitar a troca por e-mail. O pedido tem espera de 72 horas e pode ser cancelado pelo link enviado.'],
  ['E-mail de recuperação','Para recuperar o acesso, guardamos o e-mail verificado de forma cifrada e uma assinatura para localizar a conta. O servidor pode ler o endereço para enviar códigos e avisos de segurança pelo provedor de e-mail da hospedagem. O endereço não aparece no perfil. Contas antigas precisam confirmar o e-mail uma vez antes de usar apenas o identificador. Trocar a senha encerra as sessões, preserva o autenticador e não recupera a frase do cofre.'],
  [
    'Comentários e participação',
    'Os comentários passam por filtros e moderação antes de se tornarem públicos. A gestão pode vinculá-los à conta. Não publique informações pessoais, ofensas, ameaças ou conteúdo ilícito.',
  ],
  [
    'Envio de relatos pelo portal',
    MODERATION_NOTICE +
      ' Não inclua dados de terceiros. A retirada na Minha Sala de Aula remove a publicação do portal. Revisões, backups e cópias externas podem persistir. Para pedidos sobre sua conta, use o contato em Transparência.',
  ],
  [
    'Visualizações e categorias dos relatos',
    'Com as estatísticas habilitadas e após este aceite, registramos apenas contagens por dia, área pública e código da publicação, sem nome, IP, localização ou identificador do visitante no contador. Cada página conta no máximo uma vez por aba a cada 30 minutos. Respeitamos Do Not Track e Global Privacy Control. Esses totais agregados não identificáveis permanecem no histórico do projeto, não representam pessoas únicas e podem conter acessos automatizados. Quem envia um relato escolhe os temas. A moderação confere a classificação antes da publicação. Essas categorias não são diagnósticos sobre os autores.',
  ],
  [
    'Origem dos acessos',
    'Após aceitar estes termos, com estatísticas habilitadas, o site conta entradas por mês e categoria de origem (Instagram, busca, referência ou direto/não identificado). O servidor verifica a sessão e o aceite. O contador recebe a categoria e a versão dos termos e não armazena a URL completa, fbclid, nome, GPS ou identificador do visitante. Evita repetir a contagem na mesma aba por 30 minutos; não mede pessoas únicas. Guarda totais por até 24 meses e respeita os sinais Do Not Track e Global Privacy Control. Bloqueios de rastreamento e links sem referência limitam a atribuição. A hospedagem mantém registros técnicos próprios.',
  ],
  [
    'Finalidade e acesso',
    'O Voz do Professor é uma plataforma informativa de pesquisa, idealizada por Matheus da Silva Andrade. A leitura pública é gratuita. É possível experimentar uma pergunta à IA sem entrar. Para limitar abusos, um identificador derivado da conexão restringe novas tentativas por 24 horas. Este navegador registra que o teste foi usado. Para continuar, salvar ou enviar relatos é preciso entrar. As consultas com IA se destinam a profissionais da educação maiores de 18 anos no Brasil.',
  ],
  [
    'Consultas e fontes',
    'A IA pode errar, omitir contexto ou apresentar dados desatualizados. Confira salários, vigência de normas, requisitos e prazos diretamente nas fontes. O serviço não substitui orientação profissional individual e não garante vaga, contratação ou cobertura completa. Links externos seguem as regras de seus responsáveis.',
  ],
  [
    'Envio ao Google',
    'Uma consulta com IA envia ao Google o tema, a pergunta e o histórico recente da conversa e os filtros informados, inclusive cidade e estado. Não inclua nomes, contatos, documentos, currículos ou dados de terceiros. Nome e foto do seu perfil privado não são enviados à IA. O uso do provedor segue suas condições e política de privacidade.',
  ],
  [
    'Estatísticas agregadas',
    'Ao enviar uma consulta com IA, você concorda com a contagem agregada das consultas concluídas por tema, estado e mês, quando a ferramenta de estatísticas estiver habilitada. Essa confirmação é requisito para usar a consulta; o catálogo continua acessível sem consultar a IA. O contador não guarda pergunta, resposta, cidade, nome, foto ou identificador do visitante. Os totais são mantidos por até 24 meses; grupos com menos de cinco registros não são exibidos. Antes desta versão, a participação era opcional, o que limita comparações históricas. Os números não representam visitantes únicos nem todos os professores.',
  ],
  [
    'Armazenamento e limites',
    'Perfil privado, foto e consultas salvas são protegidos por criptografia no servidor. O serviço pode ler esses dados para sincronizá-los. Salvamentos vinculados à conta geram totais públicos por notícia. A importação de conteúdo da versão anterior requer a antiga frase pessoal.',
  ],
  [
    'Relatos e responsabilidade',
    'Para enviar pelo site, entre na conta e escolha Adicionar relato em Voz do Professor. Acompanhe ou retire a autorização em Meus envios. Ao optar pelo formulário em PDF e pelo e-mail, o destinatário e o provedor veem o endereço remetente. O ditado opcional da IA usa o serviço de reconhecimento do navegador, que pode transmitir áudio ao seu provedor. Revise o texto antes de enviar.',
  ],
  [
    'Uso responsável e atualizações',
    'Não tente contornar limites, explorar falhas, obter dados de terceiros ou usar o serviço para fins ilegais. Preserve créditos e direitos das fontes ao reutilizar conteúdo. Mudanças nas condições são identificadas pela data desta versão e apresentadas no perfil. Dúvidas e solicitações: vozdoprofessoroficial@gmail.com.',
  ],
];
