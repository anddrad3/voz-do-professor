import './profile-editor.css';
import { field, select, icon } from '../ui.js';
import { avatar } from './personalization.js';
import { hasEdits } from './profile-guard.js';
const states =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const names =
  'Acre|Alagoas|Amapá|Amazonas|Bahia|Ceará|Distrito Federal|Espírito Santo|Goiás|Maranhão|Mato Grosso|Mato Grosso do Sul|Minas Gerais|Pará|Paraíba|Paraná|Pernambuco|Piauí|Rio de Janeiro|Rio Grande do Norte|Rio Grande do Sul|Rondônia|Roraima|Santa Catarina|São Paulo|Sergipe|Tocantins'.split(
    '|',
  );
const interests = [
  ['news', 'newspaper', 'Notícias', 'O que muda na sua região e na sua área'],
  ['legislation', 'scale', 'Direitos e legislação', 'Leis, normas e carreira'],
  ['opportunities', 'briefcase-business', 'Oportunidades', 'Vagas, editais e cursos'],
];
function countries(selected) {
  const list =
    'BR AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(
      ' ',
    );
  if (selected && !list.includes(selected)) list.push(selected);
  const labels = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
  return list
    .map((k) => [k, /^[A-Z]{2}$/.test(k) ? labels.of(k) : k])
    .sort(([a, x], [b, y]) => (a === 'BR' ? -1 : b === 'BR' ? 1 : x.localeCompare(y, 'pt-BR')));
}
export function profileEditor(p, prefs) {
  const country = p.country || 'BR';
  return `<form class="room-editor" data-form="local-profile" data-cs="skip">
 <aside class="room-id">
 <h2>Meu perfil</h2>
 <div class="room-pass">
 <div class="room-stripe"></div>
 <div class="room-picture"><div data-photo-preview>${avatar(p.avatar)}</div></div>
 <div class="room-printed"><strong data-print="name"></strong><span data-print="discipline"></span><span data-print="place"></span></div>
 <div class="room-photo">
 <input type="hidden" name="avatarData" value="">
 <button type="button" class="button" data-photo-editor>${icon('camera')}<span>${p.avatar?'Trocar foto':'Escolher foto'}</span></button>
 <input type="checkbox" hidden name="removeAvatar">
 <button type="button" class="button" data-remove-photo ${p.avatar?'':'hidden'}>${icon('trash-2')}<span>Remover foto</span></button>
 </div></div>
 <p class="room-private">${icon('lock-keyhole')}Nome e foto são opcionais, ficam na conta e não são enviados à IA.</p></aside>
 <div class="room-data">
 <section><h3>Sobre você</h3><div class="room-pair">${field('name', 'Como quer ser chamado', p.name || '', 'text', 'maxlength="60" autocomplete="nickname"')}${field('discipline', 'Disciplina ou área', p.discipline || '', 'text', 'maxlength="80"')}</div></section>
 <section><div class="room-region"><h3>Região</h3><button type="button" class="button small" data-action="geolocate">${icon('locate-fixed')}Usar minha localização</button></div>
 ${select('country', 'País', countries(country), country, false)}
 <div class="room-pair">${select('state', 'Estado', [['', 'Todos'], ...states.map((uf, i) => [uf, names[i]])], p.state, false)}${field('city', 'Cidade', p.city || '', 'text', 'maxlength="100" autocomplete="address-level2"')}</div>
 <small>O navegador pede sua permissão antes de localizar você.</small></section>
 <section><h3>Interesses</h3>
 ${interests.map(([key, symbol, label, excerpt]) => `<label class="room-interest">${icon(symbol)}<span>${label}<small>${excerpt}</small></span><input type="checkbox" role="switch" name="${key}" ${prefs[key] ? 'checked' : ''}></label>`).join('')}</section>
 <section><p data-room-summary></p><div class="room-actions"><button class="button">Salvar na conta</button><span data-room-status role="status"></span></div></section>
 <section class="room-actions"><small>Limpar a sala não altera seu perfil.</small><button type="button" class="button small" data-member-action="erase-vault">${icon('trash-2')}Apagar itens da sala</button></section>
 </div></form>`;
}
export function bindEditor(main) {
  const form = main.querySelector('.room-editor');
  if (!form) return;
  const input = (k) => form.elements.namedItem(k);
  const remove=form.querySelector('[data-remove-photo]');
  const preview=form.querySelector('[data-photo-preview]');
  let previous='';
  remove.addEventListener('click',()=>{
    const marked=input('removeAvatar');
    marked.checked=!marked.checked;
    if(marked.checked){previous=preview.innerHTML;preview.replaceChildren()}
    else preview.innerHTML=previous;
    marked.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const print = (k, text) => (form.querySelector('[data-print="' + k + '"]').textContent = text);
  const update = () => {
    remove.hidden=!previous&&!preview.querySelector('img');
    remove.querySelector('span').textContent=input('removeAvatar').checked?'Desfazer':'Remover foto';
    form.querySelector('[data-photo-editor] span').textContent=preview.querySelector('img')?'Trocar foto':'Escolher foto';
    input('state').disabled = input('country').value !== 'BR';
    const city = input('city').value.trim(),
      uf = input('state').value,
      place =
        [city, uf].filter(Boolean).join(', ') || input('country').selectedOptions[0]?.text || '';
    const discipline = input('discipline').value.trim();
    print('name', input('name').value.trim() || 'Seu nome');
    print('discipline', discipline);
    print('place', place);
    form
      .querySelector('.room-picture')
      .classList.toggle('without-photo', !!input('removeAvatar')?.checked);
    const topics = interests
      .filter(([key]) => input(key).checked)
      .map(([, , label]) => label.toLowerCase());
    const phrase = new Intl.ListFormat('pt-BR').format(topics);
    form.querySelector('[data-room-summary]').textContent = topics.length
      ? 'Ao abrir a sala, confira ' +
        phrase +
        ' para ' +
        place +
        (discipline ? ', com foco em ' + discipline : '') +
        '.'
      : 'Ative um interesse para acompanhar novidades na sua sala.';
    form.querySelector('[data-room-status]').textContent = hasEdits()
      ? 'Alterações pendentes'
      : 'Tudo salvo';
  };
  form.addEventListener('input', update);
  form.addEventListener('change', (event) => {
    if (event.target.name === 'country' || event.target.name === 'state') input('city').value = '';
    if (event.target.name === 'country') input('state').value = '';
    queueMicrotask(update);
  });
  update();
}
