"""Gera o guia público. Requer ReportLab; fontes Arial ou DejaVu Sans."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, KeepTogether
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
import shutil
import os
import re
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'output/pdf/guia-voz-do-professor.pdf'
OUT.parent.mkdir(parents=True,exist_ok=True)
regular=Path('C:/Windows/Fonts/arial.ttf')
bold=Path('C:/Windows/Fonts/arialbd.ttf')
if not regular.exists():
 regular=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf');bold=regular.with_name('DejaVuSans-Bold.ttf')
pdfmetrics.registerFont(TTFont('Guide',str(regular)))
pdfmetrics.registerFont(TTFont('GuideBold',str(bold)))
pdfmetrics.registerFontFamily('Guide',normal='Guide',bold='GuideBold',italic='Guide',boldItalic='GuideBold')
INK=HexColor('#1f232a');RED=HexColor('#cf333b');MUTED=HexColor('#5d626b');PALE=HexColor('#f6f3ef')
ORIGIN=os.getenv('PUBLIC_ORIGIN','https://vozdoprofessor.com.br').rstrip('/')
PREFIX=os.getenv('BASE_PATH','')
if not re.fullmatch(r'https://[a-zA-Z0-9.-]+',ORIGIN) or not re.fullmatch(r'(?:/[a-zA-Z0-9_-]+)*/?',PREFIX):
 raise ValueError('Verifique a origem HTTPS e a subpasta do guia.')
BASE=ORIGIN+PREFIX.rstrip('/')+'/'
styles={
 'kicker':ParagraphStyle('kicker',fontName='GuideBold',fontSize=9,leading=13,textColor=RED,spaceAfter=10),
 'title':ParagraphStyle('title',fontName='GuideBold',fontSize=26,leading=31,textColor=INK,spaceAfter=14),
 'intro':ParagraphStyle('intro',fontName='Guide',fontSize=12,leading=18,textColor=MUTED,spaceAfter=17),
 'h':ParagraphStyle('h',fontName='GuideBold',fontSize=14,leading=19,textColor=INK,spaceBefore=16,spaceAfter=6),
 'p':ParagraphStyle('p',fontName='Guide',fontSize=11.5,leading=17.8,textColor=INK,spaceAfter=9),
 'small':ParagraphStyle('small',fontName='Guide',fontSize=10,leading=15,textColor=MUTED,spaceAfter=7),
}
def P(text,style='p'):return Paragraph(text,styles[style])
def section(title,text):return [P(title,'h'),P(text)]
def link(path,label):return f'<link href="{BASE}{path}" color="#ba2934"><u>{label}</u></link>'
def box(title,text):
 t=Table([[P(title,'h')],[P(text)]],colWidths=[475]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),PALE),('BOX',(0,0),(-1,-1),.6,HexColor('#ded9d2')),('LEFTPADDING',(0,0),(-1,-1),14),('RIGHTPADDING',(0,0),(-1,-1),14),('BOTTOMPADDING',(0,-1),(-1,-1),12)]));return t
pages=[]
def page(n,title,intro,body):
 if pages:pages.append(PageBreak())
 pages.extend([P(f'GUIA DE USO  /  {n:02d}','kicker'),P(title,'title'),P(intro,'intro'),*body])
page(1,'Informação para quem ensina','Guia do Voz do Professor • vozdoprofessor.com.br',[
 *section('O projeto','O Voz do Professor reúne notícias, direitos, oportunidades e experiências docentes. É um produto de pesquisa de mestrado com atenção à educação básica e à região de Franca (SP).'),
 box('Por onde começar?','Para ler uma notícia, abra '+link('#/direitos','Direitos e Notícias')+'. Para descobrir escolas ou procurar uma vaga, escolha '+link('#/trabalhos','Trabalhos')+'. Para compartilhar uma experiência, visite '+link('#/voz','Voz do Professor')+'.'),
 *section('O que posso fazer sem conta?','Leia o catálogo, consulte o mapa e acompanhe as estatísticas. Para salvar, comentar, enviar relatos pelo site ou conversar com o assistente, entre na '+link('#/perfil','Minha Sala de Aula')+'.'),
 *section('No celular e no computador','Use os hologramas na barra inferior para mudar de seção. No celular os ícones aparecem sem os nomes. A lupa no cabeçalho procura conteúdo. Ao voltar ao início pelo logotipo, você retorna às notícias.'),
 *section('Autoria e pesquisa','Idealização e desenvolvimento de <b>Matheus da Silva Andrade</b>, mestrando em Planejamento e Análise de Políticas Públicas na Faculdade de Ciências Humanas e Sociais da Unesp, câmpus de Franca. Orientação do Prof. Dr. Genaro Alvarenga Fonseca.'),
 P(link('#/transparencia','Conheça as fontes, o projeto e as regras de uso'),'small'),
])
page(2,'Minha Sala de Aula','Guarde o que encontrou e retome a leitura em outro dispositivo.',[
 *section('Primeiro acesso','Abra o ícone de conta no cabeçalho e escolha criar conta. Use um e-mail ao qual você tenha acesso. Siga os critérios de senha e confirme o cadastro com o código enviado por e-mail.'),
 *section('Já usava o endereço antigo?','Acesse '+link('#/perfil','Minha Sala de Aula')+' com a mesma conta. O navegador pode solicitar novo login. Preferências locais do navegador e itens antigos que só existiam no dispositivo podem não aparecer no novo domínio. Preserve o navegador anterior se precisar deles.'),
 box('Esqueci minha senha','Na tela de entrada, use a opção de recuperação. Confira a caixa de entrada e o spam. Digite o código apenas no site e escolha uma senha exclusiva. Se já usa autenticador, preserve o aplicativo e sua configuração.'),
 *section('Perfil e favoritos','Ajuste a localização para facilitar as pesquisas. Ao escolher uma foto, arraste para enquadrar, ajuste o zoom e salve. Para guardar um conteúdo, toque no marcador do cartão e consulte seus favoritos na Sala.'),
 *section('Privacidade no dia a dia','Em computador compartilhado, encerre a sessão ao terminar. Guarde sua senha e seus códigos em local seguro. Não compartilhe dados de estudantes em comentários ou perguntas.'),
 P(link('#/perfil','Acessar minha conta'),'small'),
])
page(3,'Direitos, notícias e IA','Confira a origem de cada informação antes de tomar uma decisão.',[
 *section('Leia a publicação','Em '+link('#/direitos','Direitos e Notícias')+', abra o título do cartão. Confira a data, o local e a fonte. Para ler o texto integral, siga o link da instituição responsável. A página original pode mudar depois da coleta.'),
 *section('Procure um tema','A lupa busca no portal. Para uma pergunta, toque no Bigode, o mascote da barra inferior. Entre na sua conta, escolha uma sugestão ou escreva a dúvida. Informe município, estado e rede de ensino quando forem relevantes.'),
 box('Exemplo de consulta','“Qual é o piso salarial docente em Franca, SP, para a rede municipal? Indique a norma e a jornada de referência.” Confira o ano e a carga horária no documento indicado.'),
 *section('Como verificar uma resposta','O Bigode usa inteligência artificial. Compare o resumo com a fonte original. Uma proposta ainda em tramitação pode mudar. Em questões funcionais, confirme a norma vigente com a instituição responsável.'),
 *section('Quando a resposta não chega','Se faltar contexto, detalhe a pergunta. Se houver limite de uso ou indisponibilidade do serviço, consulte os cartões existentes e tente mais tarde. Evite envios repetidos.'),
 P(link('#/direitos','Abrir o catálogo'),'small'),
])
page(4,'Escolas, vagas e concursos','Escolha a opção de Trabalhos que corresponde ao seu objetivo.',[
 *section('Localize uma escola','Em '+link('#/radar','Escolas')+', pesquise pela região ou autorize a localização quando preferir. Escolha o município sugerido e confira os resultados. O mapa acompanha a região selecionada.'),
 *section('Explore o mapa','Use os controles ou a roda do mouse para ajustar a escala. Toque em um marcador para consultar o cadastro. Na lista, use <b>Onde fica?</b> para destacar o ponto no mapa. A posição pode ser aproximada.'),
 box('Antes de fazer uma visita','Confirme telefone, e-mail e endereço com a instituição. A presença de um estabelecimento no cadastro não indica vaga aberta.'),
 *section('Vagas privadas','Abra '+link('#/oportunidades','Vagas privadas')+' e indique disciplina, cidade e distância desejada. Procure o anúncio da instituição para confirmar requisitos, prazo e canal de candidatura.'),
 *section('Concursos públicos','Em '+link('#/concursos','Concursos públicos')+', procure oportunidades compatíveis com sua formação. Confira edital, retificações, período de inscrição, jornada e remuneração na página oficial da banca.'),
 P(link('#/trabalhos','Ir para Trabalhos'),'small'),
])
page(5,'A voz dos professores','Compartilhe experiências sem expor alunos ou terceiros.',[
 *section('Prepare seu relato','Em '+link('#/voz','Voz do Professor')+', leia as experiências publicadas. Para contribuir, entre em sua conta, escolha um tema e escreva o que aconteceu. Revise o pedido de anonimato e o consentimento antes de enviar.'),
 box('Proteja as pessoas envolvidas','Retire nomes de alunos, documentos, contatos particulares e detalhes que identifiquem terceiros. Mesmo sem assinatura, uma combinação de escola, turma e data pode identificar pessoas.'),
 *section('Após o envio','O texto segue para análise. A publicação depende da moderação. Guarde a referência do relato para solicitar correção ou retirada. Um comentário também pode passar por revisão.'),
 *section('Alternativa por e-mail','Baixe o '+link('formularios/voz-do-professor.pdf','formulário editável')+', abra em um leitor compatível, escolha a finalidade e preencha os campos. Salve uma cópia e confira se as respostas ficaram gravadas. Envie ao endereço indicado no próprio PDF.'),
 *section('O que significa anonimato?','O nome pode ser omitido na publicação. Se enviar por e-mail, o destinatário e o provedor poderão ver o endereço remetente.'),
 P(link('#/voz','Abrir a área de relatos'),'small'),
])
page(6,'Estatísticas e transparência','Leia os resultados do portal considerando o período e a origem dos dados.',[
 *section('Escolha o período','Abra '+link('#/estatisticas','Estatísticas')+' e consulte os destaques. Na análise avançada, ajuste o intervalo e os filtros disponíveis. Verifique se o recorte selecionado corresponde ao que deseja comparar.'),
 *section('Leve os gráficos com você','Na análise avançada, use a opção de baixar o relatório em PDF. Confira o período e os filtros antes de compartilhar. Guarde também a data da consulta, pois o portal recebe atualizações.'),
 box('O que os números mostram?','Uma mesma pessoa pode abrir várias páginas. Visualizações do portal, alcance no Instagram e número de publicações medem fenômenos diferentes. Não some esses indicadores para estimar pessoas únicas.'),
 *section('Compare com cuidado','Um mês ainda em andamento cobre menos dias. Alguns dados podem ficar indisponíveis ou agrupados para proteger a privacidade. A ausência de um número não significa zero.'),
 *section('Fontes e atualizações','Veja a metodologia e o histórico em '+link('#/transparencia','Transparência')+'. A coleta diária começa às 8h de Brasília e depende da disponibilidade das fontes. Consulte o documento original para confirmar mudanças recentes.'),
 P(link('','Voltar ao Voz do Professor'),'small'),
])
def decorate(c,doc):
 w,h=doc.pagesize
 c.setFillColor(RED);c.rect(0,h-8,w,8,fill=1,stroke=0)
 c.setFont('GuideBold',9);c.setFillColor(RED);c.drawString(46,h-35,'VOZ DO PROFESSOR')
 c.setFont('Guide',8);c.setFillColor(MUTED);c.drawRightString(w-46,h-35,'GUIA DA PLATAFORMA')
 c.setStrokeColor(HexColor('#ded9d2'));c.line(46,43,w-46,43)
 c.setFont('Guide',8);c.drawString(46,29,'Portal 6.4  |  28/12/2026');c.drawRightString(w-46,29,f'{doc.page} / 6')
 c.linkURL(BASE,(46,20,290,42),relative=0,thickness=0)
doc=SimpleDocTemplate(str(OUT),pagesize=(595.28,841.89),rightMargin=46,leftMargin=46,topMargin=61,bottomMargin=57,title='Voz do Professor - Guia de uso',author='Matheus da Silva Andrade',subject='Funcionalidades e instruções para usuários da plataforma')
doc.build(pages,onFirstPage=decorate,onLaterPages=decorate)
public=ROOT/'public/guias';public.mkdir(exist_ok=True);shutil.copyfile(OUT,public/OUT.name)
print(str(OUT))
