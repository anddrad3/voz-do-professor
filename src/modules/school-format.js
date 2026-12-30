export function schoolName(name) {
  if (!name || name !== name.toLocaleUpperCase('pt-BR')) return name;
  return name.toLocaleLowerCase('pt-BR').replace(/[\p{L}\d]+/gu,(word,i)=>{
    if (i && /^(de|da|das|do|dos|e|em|para|a|o)$/.test(word)) return word;
    if (/^(emei|emef|emeief|cemei|cei|cmei|ee|eeef|eeem|eeeb|ciep|etec|senai|senac|ifsp|cfc|apae|[ixv]+)$/.test(word)) return word.toUpperCase();
    return word[0].toUpperCase()+word.slice(1);
  });
}
export function otherCourse(name) {
  const key = name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  return /\b(auto[ -]?escola|academia|bale|ballet|danca|yoga|natacao|pilates|artes marciais|cfc|formacao de condutores|idiomas|ingles|cursinho|pre[ -]?vestibular|cursos livres|reforco escolar|escola de (musica|futebol|artes|informatica))\b/.test(key);
}

export function pointGroups(points, zoom, project) {
  const cells = new Map(), groups = new Map();
  for (const p of points) {
    const xy = project([p.lat,p.lng],zoom);
    const key = zoom < 15 ? Math.floor(xy.x/48)+':'+Math.floor(xy.y/48) : p.lat.toFixed(6)+','+p.lng.toFixed(6);
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(p);
  }
  for (const [key,batch] of cells) {
    const ids = batch.map(p=>p.id);
    groups.set(zoom+'-'+key+'-'+ids.join(','),{point:batch[0], ids, cluster:zoom<15 && ids.length>1});
  }
  return groups;
}
