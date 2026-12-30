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
    let key=p.lat.toFixed(6)+','+p.lng.toFixed(6);
    if(zoom<15){
      const x=Math.floor(xy.x/44), y=Math.floor(xy.y/44);
      key=x+':'+y;
      if (!cells.has(key)) {
        outer: for(let a=x-1;a<=x+1;a++) for(let b=y-1;b<=y+1;b++){
          const near=cells.get(a+':'+b)?.[0];
          if(!near)continue;
          const pos=project([near.lat,near.lng],zoom);
          if(Math.hypot(pos.x-xy.x,pos.y-xy.y)<45){key=a+':'+b; break outer;}
        }
      }
    }
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(p);
  }
  for (const [key,batch] of cells) {
    const ids = batch.map(p=>p.id);
    groups.set(zoom+'-'+key+'-'+ids.join(','),{point:batch[0], ids, cluster:zoom<15 && ids.length>1});
  }
  return groups;
}
