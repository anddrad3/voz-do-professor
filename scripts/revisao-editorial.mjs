// Uso local. Recebe somente itens públicos e rascunhos já redigidos. Não chama a IA nem publica.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { draftForReview } from '../shared/editorial-review.js';
const [catalogPath, editsPath] = process.argv.slice(2);
if (!catalogPath || !editsPath) throw Error('Informe catálogo e propostas em JSON.');
const rows = JSON.parse(await readFile(catalogPath,'utf8'));
const edits = JSON.parse(await readFile(editsPath,'utf8'));
const queue = [], pending = [];
const clean = s=>String(s||'').replace(/[\r\n]+/g,' ').replace(/[<>]/g,'').trim();
for (const row of rows) {
  if(row.kind!=='content' || row.type==='Notícia' && (row.body||row.summary)) continue;
  const edit=edits[row.id];
  if(!edit || edit.url!==row.sourceUrl || edit.revision!==row.revision || !edit.evidence){
    pending.push(row);
    continue;
  }
  if(row.type==='Legislação' && (!edit.shortTitle || !edit.subtitle || edit.sections?.length!==4)) throw Error('Norma incompleta.');
  if(row.type==='Notícia' && !edit.summary)throw Error('Resumo ausente.');
  queue.push({...draftForReview(row,edit),evidence:edit.evidence,number:edit.number,original:row.title});
}
const md=['# Voz do Professor · revisão de Matheus','',
  'Rascunhos de IA, sem aprovação ou publicação. Confira cada fonte e a vigência da norma antes de usar. A data de assinatura não determina sozinha a entrada em vigor. O texto de cada ementa foi mantido como referência. Sugestões de leitura são orientações editoriais.','',
  queue.length+' propostas · '+pending.length+' itens para conferir na origem',''];
for(const item of queue){
 md.push('## '+clean(item.shortTitle?item.shortTitle+' · '+item.number:item.original),'',
  '[Fonte original]('+encodeURI(item.source)+') · '+clean(item.evidence)+' · revisão '+item.revision,'');
 if(item.sections){
  md.push('> '+clean(item.subtitle),'');
  ['O que muda','Para quem vale','Desde quando','O que o professor pode fazer'].forEach((label,i)=>md.push('- **'+label+'** — '+clean(item.sections[i])));
 }else md.push(clean(item.summary));
 md.push('','- [ ] Conferido por Matheus','');
}
md.push('## Pendências de fonte ou classificação','');
for(const p of pending)md.push('- ['+clean(p.title)+']('+encodeURI(p.sourceUrl)+')');
await mkdir('tmp/revisao',{recursive:true});
const file='tmp/revisao/fila-'+Date.now();
await writeFile(file+'.json',JSON.stringify(queue,null,2),{flag:'wx'});
await writeFile(file+'.md',md.join('\n'),{flag:'wx'});
console.log(file,queue.length,pending.length);
