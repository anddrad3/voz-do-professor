import './profile-editor.css';
import { field, select, icon } from '../ui.js';
import { avatar } from './personalization.js';
import { hasEdits } from './profile-guard.js';
export function profileEditor(p) {
  return `<form class="room-editor" data-form="local-profile" data-cs="skip">
 <aside class="room-id">
 <h2>Meu perfil</h2>
 <div class="room-pass">
 <div class="room-stripe"></div>
 <div class="room-picture"><div data-photo-preview>${avatar(p.avatar)}</div></div>
 <div class="room-printed"><strong data-print="name"></strong><span data-print="discipline"></span></div>
 <div class="room-photo">
 <input type="hidden" name="avatarData" value="">
 <button type="button" class="button" data-photo-editor>${icon('camera')}<span>${p.avatar?'Trocar foto':'Escolher foto'}</span></button>
 <input type="checkbox" hidden name="removeAvatar">
 <button type="button" class="button" data-remove-photo ${p.avatar?'':'hidden'}>${icon('trash-2')}<span>Remover foto</span></button>
 </div></div>
 <p class="room-private">${icon('lock-keyhole')}Nome e foto são opcionais, ficam na conta e não são enviados à IA.</p></aside>
 <div class="room-data">
 <section><h3>Sobre você</h3><div class="room-pair">${field('name', 'Como quer ser chamado', p.name || '', 'text', 'maxlength="60" autocomplete="nickname"')}${field('discipline', 'Disciplina ou área', p.discipline || '', 'text', 'maxlength="80"')}</div></section>
 <section><div class="room-actions"><button class="button">Salvar na conta</button><span data-room-status role="status"></span></div></section>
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
    const discipline = input('discipline').value.trim();
    print('name', input('name').value.trim() || 'Seu nome');
    print('discipline', discipline);
    form
      .querySelector('.room-picture')
      .classList.toggle('without-photo', !!input('removeAvatar')?.checked);
    form.querySelector('[data-room-status]').textContent = hasEdits()
      ? 'Alterações pendentes'
      : 'Tudo salvo';
  };
  form.addEventListener('input', update);
  form.addEventListener('change',update);
  update();
}
