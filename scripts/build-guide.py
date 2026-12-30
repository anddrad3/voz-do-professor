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
 *section('O que posso fazer sem conta?','Leia o catálogo, consulte o mapa e veja as estatísticas. Você pode testar uma pergunta ao assistente. Para continuar a conversa, salvar itens ou enviar relatos, entre na '+link('#/perfil','Minha Sala de Aula')+'.'),
 *section('No celular e no computador','Use o menu na parte de baixo do celular ou à esquerda no computador. Cada holograma tem uma legenda. A lupa abre a busca. O logotipo leva de volta às notícias.'),
 *section('Autoria e pesquisa','Idealização e desenvolvimento de <b>Matheus da Silva Andrade</b>, mestrando em Planejamento e Análise de Políticas Públicas na Faculdade de Ciências Humanas e Sociais da Unesp, câmpus de Franca. Orientação do Prof. Dr. Genaro Alvarenga Fonseca.'),
 P(link('#/transparencia','Conheça as fontes, o projeto e as regras de uso'),'small'),
])
page(2,'Minha Sala de Aula','Guarde o que encontrou e retome a leitura em outro dispositivo.',[
 *section('Primeiro acesso','Em Criar conta, escolha um identificador. Peça o código por e-mail e confira o spam e a aba Promoções. Digite o código, crie sua senha e informe estado e cidade ou Exterior. Leia os '+link('#/termos','Termos e Condições')+' e marque o aceite para concluir.'),
 *section('Por que informar a cidade?','A cidade serve para estatísticas agregadas. Cidades com menos de cinco contas aparecem juntas em Outras. Seu cadastro não escolhe o que aparece para você. Se já tem conta, pode completar esse campo no perfil.'),
 box('Esqueci minha senha','Na tela de entrada, peça o código de recuperação. Digite-o apenas no portal e escolha outra senha. Se já usa um autenticador, mantenha o aplicativo e a configuração atual.'),
 *section('Perfil e favoritos','Na Sala, arraste a foto e ajuste o zoom. Se tocar em Remover foto, pode desfazer até salvar. Toque no marcador de uma publicação para guardá-la. Abra o menu da foto para sair da conta.'),
 *section('Proteja sua conta','No perfil, ative a verificação em duas etapas. Leia o QR Code no aplicativo autenticador ou toque em Abrir no autenticador. Confirme o código no portal. Nunca compartilhe a chave, o QR ou o código.'),
 P(link('#/perfil','Acessar minha conta'),'small'),
])
page(3,'Direitos, notícias e IA','Confira a origem de cada informação antes de tomar uma decisão.',[
 *section('Leia a publicação','Em '+link('#/direitos','Direitos e Notícias')+', abra o título e confira data e fonte. Use Compartilhar para copiar o link ou abrir o WhatsApp. Citar copia a referência. Para consultar a íntegra de uma lei, siga o link da fonte oficial.'),
 *section('Procure um tema','A lupa busca no portal. Toque no Bigode com o selo I.A e escolha uma sugestão ou escreva sua pergunta. Ao rolar a página, toque no mascote para reabrir a conversa. Informe cidade, estado e rede se forem relevantes para a pergunta.'),
 box('Exemplo de consulta','“Qual é o piso salarial docente em Franca, SP, para a rede municipal? Indique a norma e a jornada de referência.” Confira o ano e a carga horária no documento indicado.'),
 *section('Como verificar uma resposta','O Bigode usa inteligência artificial. Compare o resumo com a fonte original. Uma proposta ainda em tramitação pode mudar. Em questões funcionais, confirme a norma vigente com a instituição responsável.'),
 *section('Quando a resposta não chega','Se faltar contexto, detalhe a pergunta. Se houver limite de uso ou indisponibilidade do serviço, consulte os cartões existentes e tente mais tarde. Evite envios repetidos.'),
 P(link('#/direitos','Abrir o catálogo'),'small'),
])
page(4,'Escolas, vagas e concursos','Escolha a opção de Trabalhos que corresponde ao seu objetivo.',[
 *section('Localize uma escola','Em '+link('#/trabalhos','Trabalhos')+', responda a “Onde você quer trabalhar?”. Selecione uma cidade ou UF ou autorize a localização. A região vale só nesta busca. Confira concursos e vagas antes da lista de escolas.'),
 *section('Explore o mapa','Os círculos numerados reúnem estabelecimentos próximos. Toque para aproximar. Selecione um ponto para abrir os dados ou use <b>Onde fica?</b> na lista para destacar o endereço no mapa.'),
 box('Antes de fazer uma visita','Telefones e endereços podem estar desatualizados. A separação de cursos e academias é estimada pelo nome. Estar no cadastro não significa ter vaga aberta.'),
 *section('Vagas privadas','Em '+link('#/trabalhos/oportunidades','Vagas privadas')+', consulte os anúncios cadastrados sem precisar usar a IA. Confira disciplina, prazo, salário e o canal de candidatura diretamente com a instituição.'),
 *section('Concursos públicos','Em '+link('#/concursos','Concursos públicos')+', procure oportunidades compatíveis com sua formação. Confira edital, retificações, período de inscrição, jornada e remuneração na página oficial da banca.'),
 P(link('#/trabalhos','Ir para Trabalhos'),'small'),
])
page(5,'A voz dos professores','Compartilhe experiências sem expor alunos ou terceiros.',[
 *section('Prepare seu relato','No mural '+link('#/voz','Voz do Professor')+', escolha Adicionar relato. Entre na conta, indique o tema, escreva e revise a opção de anonimato. Confira o consentimento antes de enviar para moderação.'),
 box('Proteja as pessoas envolvidas','Retire nomes de alunos, documentos, contatos particulares e detalhes que identifiquem terceiros. Mesmo sem assinatura, uma combinação de escola, turma e data pode identificar pessoas.'),
 *section('Após o envio','Seu texto segue cifrado para análise. Em '+link('#/perfil/envios','Meus envios')+', acompanhe o pedido ou retire a autorização. No mural, abra um relato aprovado para ouvir, salvar, citar ou compartilhar o link.'),
 *section('Alternativa por e-mail','Baixe o '+link('formularios/voz-do-professor.pdf','formulário editável')+', abra em um leitor compatível, escolha a finalidade e preencha os campos. Salve uma cópia e confira se as respostas ficaram gravadas. Envie ao endereço indicado no próprio PDF.'),
 *section('O que significa anonimato?','O nome pode ser omitido na publicação. Se enviar por e-mail, o destinatário e o provedor poderão ver o endereço remetente.'),
 P(link('#/voz','Abrir a área de relatos'),'small'),
])
page(6,'Estatísticas e transparência','Leia os resultados do portal considerando o período e a origem dos dados.',[
 *section('Escolha o período','Abra '+link('#/estatisticas','Estatísticas')+' e consulte os destaques. Na análise avançada, ajuste o intervalo e os filtros disponíveis. Verifique se o recorte selecionado corresponde ao que deseja comparar.'),
 *section('Leve os gráficos com você','Na análise avançada, use a opção de baixar o relatório em PDF. Confira o período e os filtros antes de compartilhar. Guarde também a data da consulta, pois o portal recebe atualizações.'),
 box('O que os números mostram?','Uma mesma pessoa pode abrir várias páginas. Visualizações do portal, alcance no Instagram e número de publicações medem fenômenos diferentes. Não some esses indicadores para estimar pessoas únicas.'),
 *section('Compare com cuidado','Um mês ainda em andamento cobre menos dias. Alguns dados podem ficar indisponíveis ou agrupados para proteger a privacidade. A ausência de um número não significa zero.'),
 *section('Fontes e atualizações','Consulte as fontes, os termos, o histórico e este guia em '+link('#/transparencia','Transparência')+'. As atualizações dependem da disponibilidade das fontes. Confira o documento original antes de usar uma informação.'),
 P(link('','Voltar ao Voz do Professor'),'small'),
])
def decorate(c,doc):
 w,h=doc.pagesize
 c.setFillColor(RED);c.rect(0,h-8,w,8,fill=1,stroke=0)
 c.setFont('GuideBold',9);c.setFillColor(RED);c.drawString(46,h-35,'VOZ DO PROFESSOR')
 c.setFont('Guide',8);c.setFillColor(MUTED);c.drawRightString(w-46,h-35,'GUIA DA PLATAFORMA')
 c.setStrokeColor(HexColor('#ded9d2'));c.line(46,43,w-46,43)
 c.setFont('Guide',8);c.drawString(46,29,'Portal 6.7  |  30/12/2026');c.drawRightString(w-46,29,f'{doc.page} / 6')
 c.linkURL(BASE,(46,20,290,42),relative=0,thickness=0)
doc=SimpleDocTemplate(str(OUT),pagesize=(595.28,841.89),rightMargin=46,leftMargin=46,topMargin=61,bottomMargin=57,title='Voz do Professor - Guia de uso',author='Matheus da Silva Andrade',subject='Funcionalidades e instruções para usuários da plataforma')
doc.build(pages,onFirstPage=decorate,onLaterPages=decorate)
public=ROOT/'public/guias';public.mkdir(exist_ok=True);shutil.copyfile(OUT,public/OUT.name)
print(str(OUT))
