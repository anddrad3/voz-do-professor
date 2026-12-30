const comparable = value => String(value ?? '').normalize('NFC').toLocaleLowerCase('pt-BR')
  .replace(/[\s\p{P}]+/gu,' ').trim();
export function simpleLanguage(record) {
  const text=comparable(record.summary);
  if (!text || record.aiGenerated) return '';
  const originals=[record.title,record.title?.split(' · ').slice(1).join(' · '),record.body,record.ementa,record.excerpt];
  return originals.some(v=>comparable(v)===text) ? '' : record.summary;
}
export function draftForReview(record, draft) {
  if(!record.id||!record.sourceUrl?.startsWith('https://')) throw Error('Referência obrigatória.');
  if(draft.shortTitle?.trim().split(/\s+/).length>8) throw Error('Limite de oito palavras.');
  if(draft.summary && [...new Intl.Segmenter('pt-BR',{granularity:'sentence'}).segment(draft.summary)].length>2) throw Error('Limite de duas frases.');
  return {id:record.id,source:record.sourceUrl,revision:record.revision,shortTitle:draft.shortTitle,
    subtitle:draft.subtitle,summary:draft.summary,sections:draft.sections,by:'IA',status:'Em revisão',reviewer:'Matheus'};
}
