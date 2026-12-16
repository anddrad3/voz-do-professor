"""Render the editable comparative report. Needs ReportLab and Segoe UI fonts on Windows."""
from pathlib import Path
import re
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.utils import simpleSplit
from pypdf import PdfReader

base=Path(__file__).resolve().parents[1]
docs=base/'docs/reports'
src=(docs/'ATUALIZACAO_JAPONESA_ANTES_E_DEPOIS.md').read_text(encoding='utf8')
out=docs/'Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf'
for name,file in [('Body','segoeui'),('Bold','segoeuib'),('Light','segoeuil')]:
 fm.registerFont(TTFont(name,str(Path('C:/Windows/Fonts')/(file+'.ttf'))))
ink='#14212F'
grey='#485669'
red='#AA243A'
light='#F3F5F7'
white='#FFFFFF'
line='#DDE2E7'
W,H=842,595
c=canvas.Canvas(str(out),pagesize=(W,H),pageCompression=1)
c.setTitle('Voz do Professor | Atualização Japonesa · Antes e depois')
c.setAuthor('Voz do Professor')
sections=src.split('\n## ')
baseline,preview=sections[0].splitlines()[5].split(' → ')
def rect(x,y,w,h,clr):
 c.setFillColor(HexColor(clr)); c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def text(x,y,s,pt=12,font='Body',clr=ink):
 assert x+fm.stringWidth(s,font,pt)<W-18,(s,x,pt)
 c.setFillColor(HexColor(clr));c.setFont(font,pt);c.drawString(x,H-y,s)
def para(x,y,s,width,pt=12,font='Body',clr=grey,leading=1.38):
 for l in simpleSplit(s,font,pt,width):
  text(x,y,l,pt,font,clr);y+=leading*pt
 return y
def shot(path,x,y,w,height):
 img=ImageReader(str(path));iw,ih=img.getSize();sc=min(w/iw,height/ih);a,b=iw*sc,ih*sc
 c.drawImage(img,x+(w-a)/2,H-y-b,width=a,height=b,mask='auto')
def finish(n):
 rect(36,555,770,1,line);text(36,574,'VOZ DO PROFESSOR     /     RELATÓRIO DE EVOLUÇÃO',9,'Bold',grey)
 text(603,574,'PRÉVIA    •    '+preview.split('-')[-1].upper(),9,'Bold',grey)
 text(765,574,f'{n:02} / {len(sections):02}',9,'Bold',red);c.showPage()
def top(n,title):
 rect(36,26,22,4,red);text(67,32,'ATUALIZAÇÃO JAPONESA',10,'Bold',red)
 text(659,32,baseline+'    /    '+preview,11,'Body',grey)
 text(36,77,title,27,'Bold');c.bookmarkPage(str(n));c.addOutlineEntry(title,str(n))
def cover():
 rect(0,0,W,H,ink)
 rect(0,0,10,H,red)
 rect(50,49,164,77,white);shot(base/'public/logo.png',59,52,146,70)
 text(50,184,'VOZ DO PROFESSOR',14,'Bold','#FF9BA9')
 text(48,244,'ATUALIZAÇÃO',47,'Bold',white)
 text(48,301,'JAPONESA',53,'Bold',white)
 para(51,348,'Relatório de Evolução, Transformação e Comparação de Versões',390,19,'Light',white)
 text(51,437,baseline+'  →  '+preview,17,'Bold','#FF9BA9')
 text(51,492,'Matheus Andrade   /   Prévia de desenvolvimento',12,'Body',white)
 text(51,519,sections[0].split(' · ')[1]+'   •   Produção mantida na versão 4.3.0',11,'Body','#C9D8E6')
 c.saveState();c.setStrokeColor(HexColor('#36495B'))
 for radius in (104,151,196,229):c.circle(650,300,radius,stroke=1,fill=0)
 for x,y in [(527,388),(775,232),(623,495),(593,161),(740,335),(466,232)]:
  c.setStrokeColor(HexColor('#536B83'));c.line(650,300,x,y);c.setFillColor(HexColor('#F492A0'));c.circle(x,y,5,fill=1,stroke=0)
 c.restoreState();c.setFillColor(HexColor(red));c.circle(650,300,55,fill=1,stroke=0)
 text(620,306,'VDP',24,'Bold',white);c.showPage()
def table(lines):
 rows=[[v.strip() for v in l.strip('|').split('|')] for l in lines if l.startswith('|') and '---' not in l]
 widths={5:[134,119,188,180,149],4:[156,224,215,175],3:[151,279,340]}[len(rows[0])]
 for pt in [11.5,11,10.5,10,9.5]:
  heights=[]
  for i,row in enumerate(rows):
   heights.append(16+max(len(simpleSplit(s,'Bold' if not i or not j else 'Body',pt,widths[j]-20)) for j,s in enumerate(row))*pt*1.25)
  if sum(heights)<437:break
 y=102
 for i,row in enumerate(rows):
  rect(36,y,770,heights[i],ink if i==0 else light if i%2 else white)
  x=36
  for j,s in enumerate(row):
   para(x+10,y+8+pt,s,widths[j]-20,pt,'Bold' if i==0 or j==0 else 'Body',white if not i else ink if j==0 else grey,1.25)
   x+=widths[j]
  y+=heights[i];rect(36,y,770,.45,line)
 assert y<550,y
def sections_of(body):
 return [(t.split('\n')[0].strip(),t.strip().split('\n')[1:]) for t in ('\n'+body).split('\n### ')[1:]]
def visual(n,images,blocks):
 quad=len(images)==4;mix=len(images)==2 and (images[1][1].endswith('-mobile.jpg') or images[1][1].endswith('story-empty.png'))
 for i,(label,path) in enumerate(images):
  x,w=(36+i*194,182) if quad else ((36,537) if i==0 else (598,185)) if mix else (36+i*394,376)
  text(x,105,label.upper(),9.5,'Bold',red if i or mix else grey)
  height=321 if quad else 286 if mix else 265
  rect(x,116,w,height,light)
  shot(docs/path,x,116,w,height)
 y=460 if quad else 429 if mix else 412
 for i,(name,lines) in enumerate(blocks):
  width=(770+18)/len(blocks)
  x=36+i*width
  text(x,y,name,11.5,'Bold',red)
  last=para(x,y+20,' '.join(lines).strip(),width-21,11.5 if quad else 10.8)
  assert last<559,(name,last)
def paragraphs(n,blocks):
 y=110
 for j,(title,lines) in enumerate(blocks):
  rect(36,y-13,3,17,red);text(52,y,title,15,'Bold')
  lines=[l for l in lines if l]
  y+=23
  for s in lines:
   match=re.fullmatch(r'\[(.*?)\]\((https://.*)\)',s)
   if match:
    text(52,y,match[1],12,'Bold',red);c.linkURL(match[2],(52,H-y-3,254,H-y+14));y+=16
   else:y=para(52,y,s,734,12.2,'Body',grey,1.4)
  y+=24
 assert y-24<556,(n,y)
cover()
for n,section in enumerate(sections[1:],2):
 title,body=section.split('\n',1)
 top(n,title)
 images=re.findall(r'!\[(.*?)\]\((assets/[^)]+)\)',body)
 if images:visual(n,images,sections_of(body))
 elif body.startswith('|'):table(body.splitlines())
 else:paragraphs(n,sections_of(body))
 finish(n)
c.save()
pdf=PdfReader(str(out))
assert len(pdf.pages)==len(sections)
for n,p in enumerate(pdf.pages,1):
 assert len(p.extract_text())>160,n
print(len(pdf.pages),'pages',out.stat().st_size,'bytes')
