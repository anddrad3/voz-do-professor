import {readFileSync} from 'node:fs';
import {z} from 'zod';
let cities;
export const registration = z.string().max(110).refine(v=>{
  if (v==='Exterior') return true;
  cities ??= new Set(JSON.parse(readFileSync(new URL('../../public/data/municipios.json',import.meta.url),'utf8')).map(([name,uf])=>name+' · '+uf));
  return cities.has(v);
},'Selecione a cidade da lista.');
export const placeKey=id=>'registration-city:'+id;
export function savePlace(db,id,value){
  db.prepare('INSERT OR REPLACE INTO metadata(key,value) VALUES(?,?)').run(placeKey(id),value);
}
export function placeCounts(db) {
  const result=[];
  let other=0;
  for(const {label,value} of db.prepare("SELECT x.value label,count(*) value FROM members m JOIN metadata x ON x.key='registration-city:'||m.id WHERE m.status='active' GROUP BY x.value ORDER BY count(*) DESC,x.value").all()){
    if(value<5) other+=value;
    else result.push({label,value});
  }
  if(other)result.push({label:'Outras',value:other});
  return result;
}
