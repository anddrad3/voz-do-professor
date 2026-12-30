import { h } from '../ui.js';
import { assessPassword } from '../../shared/password.js';
import './registration.css';

const states = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
let data;
const cities = () => data ??= fetch(import.meta.env.BASE_URL+'data/municipios.json',{credentials:'omit'})
  .then(r=>{if(!r.ok)throw Error();return r.json()})
  .catch(()=>{data=null;throw Error('Não foi possível carregar as cidades. Selecione o estado novamente.')});
const normalize = v => v.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function regionFields(){
 return `<fieldset class="signup-region"><legend>Onde você mora?</legend>
 <p>Serve só para sabermos de onde são os usuários. Não muda nada do que você vê.</p>
 <label>Estado<select name="signupState" required><option value="">Selecione</option>${states.map(s=>'<option>'+s+'</option>').join('')}<option value="Exterior">Moro fora do Brasil</option></select></label>
 <label>Cidade<input type="text" name="signupCity" list="signup-cities" maxlength="100" autocomplete="off" placeholder="Escolha o estado primeiro" disabled required></label>
 <datalist id="signup-cities"></datalist><small role="status"></small></fieldset>`;
}
function error(field,message){
 const form=field.form;
 const help=document.createElement('small');
 help.id='erro-'+field.name;
 help.role='alert';
 help.className='registration-error';
 help.textContent=message;
 field.setAttribute('aria-invalid','true');
 field.setAttribute('aria-errormessage',help.id);
 (field.closest('label')||field).after(help);
 return field;
}
document.addEventListener('change',async event=>{
 const uf=event.target;
 if(uf.name!=='signupState')return;
 const city=uf.form.elements.signupCity, box=uf.closest('fieldset');
 const list=box.querySelector('datalist'),status=box.querySelector('small[role=status]');
 city.value='';
 list.replaceChildren();
 city.disabled=true;
 city.closest('label').hidden=uf.value==='Exterior';
 status.textContent='';
 if(!uf.value||uf.value==='Exterior')return;
 const state=uf.value;
 status.textContent='Carregando cidades…';
 try{
  const rows=await cities();
  if(uf.value!==state||!uf.isConnected)return;
  list.innerHTML=rows.filter(r=>r[1]===state).map(([name])=>'<option value="'+h(name)+'"></option>').join('');
  city.disabled=false;
  city.placeholder='Digite sua cidade';
  status.textContent='';
 }catch(e){if(uf.value===state){status.textContent=e.message;uf.value=''}}
});
document.addEventListener('click',event=>{
 const link=event.target.closest('[data-show-terms]');
 if(!link)return;
 event.preventDefault();
 const panel=link.form.querySelector('.signup-terms');
 panel.hidden=!panel.hidden;
 link.setAttribute('aria-expanded',String(!panel.hidden));
});
export function validateSignup(form) {
 const f=form.elements;
 form.querySelectorAll('.registration-error').forEach(el=>el.remove());
 form.querySelectorAll('[aria-invalid]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-errormessage')});
 let first;
 const check=(field,valid,message)=>{if(!valid){const el=error(field,message);first??=el}};
 if(f.username){
  check(f.username,/^[a-z0-9][a-z0-9_.-]{2,39}$/i.test(f.username.value.trim()),'Use 3 a 40 letras sem acento, números, ponto, hífen ou sublinhado. Comece por uma letra ou número.');
  check(f.email,f.email.validity.valid,'Informe um e-mail válido.');
  check(f.mailCode,/^[0-9]{8}$/.test(f.mailCode.value),'Digite os 8 números recebidos por e-mail.');
  check(f.password,assessPassword(f.password.value).valid,'Use pelo menos 8 caracteres com maiúscula, minúscula, número e símbolo.');
 }
 const state=f.signupState.value;
 check(f.signupState,state,'Escolha seu estado ou indique que mora fora do Brasil.');
 let place=state;
 if(state&&state!=='Exterior'){
  const city=[...form.querySelectorAll('datalist option')].find(o=>normalize(o.value)===normalize(f.signupCity.value));
  check(f.signupCity.disabled?f.signupState:f.signupCity,city,'Escolha uma cidade da lista do estado.');
  if(city)place=city.value+' · '+state;
 }
 if(f.terms)check(f.terms,f.terms.checked,'Leia e aceite os termos para criar a conta.');
 if(first){first.focus();return null}
 return place;
}
