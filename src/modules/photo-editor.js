import './photo-editor.css';
import { dialog, toast } from '../ui.js';
import { avatar, validAvatar } from './personalization.js';
export function photoField(value = '') {
  return `<div class="photo-field"><div data-photo-preview>${avatar(value)}</div><input type="hidden" name="avatarData" value=""><button type="button" class="button" data-photo-editor>Escolher e ajustar foto</button><p class="muted small-text">Arraste uma imagem ou selecione um arquivo. Ajuste o recorte antes de salvar.</p></div>`;
}
export function editedPhoto(form) {
  const value = form.elements.avatarData?.value || '';
  if (value && !validAvatar(value))
    throw new Error('Foto inválida. Abra o editor e tente novamente.');
  return value;
}
export function installPhotoEditor() {
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-photo-editor]');
    if (!trigger) return;
    const form = trigger.closest('form');
    dialog(
      'Foto de perfil',
      `<div class="photo-editor">
        <div class="photo-drop">
          <div class="crop-ring"><canvas width="256" height="256" aria-label="Prévia do recorte da foto"></canvas>
            <label class="crop-choice" for="crop-file"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></svg>Escolher foto<small>ou arrastar aqui</small></label>
          </div>
          <div class="crop-sample"><canvas width="96" height="96" aria-label="Como aparece no perfil"></canvas><span>Prévia</span></div>
          <input id="crop-file" type="file" name="cropFile" accept="image/jpeg,image/png,image/webp" hidden>
        </div>
        <div class="crop-tools">
          <button type="button" data-open-photo><svg viewBox="0 0 24 24"><path d="M4 15v5h16v-5M12 4v11M6 10l6-6 6 6"/></svg><span>Escolher imagem</span></button>
          <button type="button" data-photo-reset disabled><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/></svg>Centralizar</button>
        </div>
        <div class="photo-sliders">
          <div class="crop-zoom"><button type="button" data-step="-0.1" aria-label="Diminuir zoom" disabled>−</button>
          <input type="range" name="zoom" aria-label="Ampliação" min="1" max="3" step=".01" value="1" disabled>
          <button type="button" data-step="0.1" aria-label="Aumentar zoom" disabled>+</button><output>100%</output></div>
          <details><summary>Posição manual</summary><label>Horizontal<input type="range" name="cropX" min="0" max="100" value="50" disabled></label><label>Vertical<input type="range" name="cropY" min="0" max="100" value="50" disabled></label></details>
        </div>
        <p class="photo-status" role="status">JPG, PNG ou WebP de até 5 MB. Edição neste dispositivo.</p>
        <div class="crop-footer"><button type="button" data-action="close-dialog">Cancelar</button>
          <button type="button" data-photo-apply disabled><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>Usar esta foto</button>
        </div></div>`,
    );
    const modal = document.querySelector('#dialog'),
      editor = modal.querySelector('.photo-editor');
    const canvas = editor.querySelector('canvas'),
      context = canvas.getContext('2d');
    const zoom = editor.querySelector('[name="zoom"]'),
      x = editor.querySelector('[name="cropX"]'),
      y = editor.querySelector('[name="cropY"]');
    const status = editor.querySelector('.photo-status'),
      drop = editor.querySelector('.photo-drop');
    let bitmap = null,
      sequence = 0,
      pointer = null;
    const fileInput = editor.querySelector('#crop-file');
    editor.querySelector('[data-open-photo]').onclick = () => fileInput.click();
    const preview = editor.querySelector('.crop-sample canvas').getContext('2d');
    const motion = !matchMedia('(prefers-reduced-motion:reduce)').matches;
    const close = (applied = false) => {
      if (!modal.open || modal.dataset.closing) return;
      if (!motion) {
        modal.close();
        return;
      }
      modal.dataset.closing = 'true';
      const animation = modal.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: applied ? 'scale(1.025)' : 'scale(.96) translateY(8px)' },
        ],
        { duration: 155, easing: 'ease-in' },
      );
      animation.onfinish = () => {
        delete modal.dataset.closing;
        if (editor.isConnected) modal.close();
      };
    };
    const dismiss = (e) => {
      if (e.type === 'cancel' || e.target.closest('[data-action="close-dialog"]')) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    modal.addEventListener('cancel', dismiss);
    modal.addEventListener('click', dismiss, true);
    for (const step of editor.querySelectorAll('[data-step]'))
      step.onclick = () => {
        zoom.value = Number(zoom.value) + Number(step.dataset.step);
        draw();
      };
    const draw = () => {
      if (!bitmap) return;
      const size = Math.min(bitmap.width, bitmap.height) / Number(zoom.value);
      context.fillStyle = '#fff';
      context.fillRect(0, 0, 256, 256);
      context.drawImage(
        bitmap,
        ((bitmap.width - size) * Number(x.value)) / 100,
        ((bitmap.height - size) * Number(y.value)) / 100,
        size,
        size,
        0,
        0,
        256,
        256,
      );
      preview.drawImage(canvas, 0, 0, 96, 96);
      editor.querySelector('output').textContent = Math.round(Number(zoom.value) * 100) + '%';
      for (const slider of [zoom, x, y])
        slider.style.setProperty(
          '--progress',
          ((slider.value - slider.min) / (slider.max - slider.min)) * 100 + '%',
        );
    };
    const load = async (file) => {
      const current = ++sequence;
      try {
        if (
          !file ||
          file.size > 5 * 1024 * 1024 ||
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
        )
          throw new Error('Selecione JPG, PNG ou WebP de até 5 MB.');
        const next = await createImageBitmap(file);
        if (current !== sequence || !modal.open) {
          next.close();
          return;
        }
        if (next.width * next.height > 40000000) {
          next.close();
          throw new Error('Imagem muito grande. Use uma foto de até 40 megapixels.');
        }
        bitmap?.close();
        bitmap = next;
        editor.classList.add('ready');
        editor.querySelector('[data-open-photo] span').textContent = 'Trocar imagem';
        zoom.value = '1';
        x.value = y.value = '50';
        editor.querySelectorAll('[disabled]').forEach((el) => (el.disabled = false));
        status.textContent = 'Arraste a foto para ajustar o enquadramento.';
        draw();
      } catch (error) {
        status.textContent = error.message;
      }
    };
    editor.querySelector('[type="file"]').addEventListener('change', (event) => {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) void load(file);
    });
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.classList.add('dragging');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      drop.classList.remove('dragging');
      void load(event.dataTransfer.files[0]);
    });
    [zoom, x, y].forEach((el) => el.addEventListener('input', draw));
    canvas.addEventListener('pointerdown', (event) => {
      if (!bitmap) return;
      pointer = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        cropX: Number(x.value),
        cropY: Number(y.value),
      };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      const size = Math.min(bitmap.width, bitmap.height) / Number(zoom.value),
        width = canvas.getBoundingClientRect().width;
      const shift = (delta, available) =>
        available > 0 ? ((delta * size) / width / available) * 100 : 0;
      x.value = String(
        Math.max(
          0,
          Math.min(100, pointer.cropX - shift(event.clientX - pointer.x, bitmap.width - size)),
        ),
      );
      y.value = String(
        Math.max(
          0,
          Math.min(100, pointer.cropY - shift(event.clientY - pointer.y, bitmap.height - size)),
        ),
      );
      draw();
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(name, () => (pointer = null));
    editor.querySelector('[data-photo-reset]').addEventListener('click', () => {
      zoom.value = '1';
      x.value = y.value = '50';
      draw();
    });
    editor.querySelector('[data-photo-apply]').addEventListener('click', () => {
      if (!bitmap) return;
      const output = document.createElement('canvas');
      output.width = output.height = 192;
      output.getContext('2d').drawImage(canvas, 0, 0, 192, 192);
      const value = output.toDataURL('image/jpeg', 0.8);
      if (!validAvatar(value)) {
        status.textContent = 'Não foi possível reduzir a imagem. Escolha outra foto.';
        return;
      }
      form.elements.avatarData.value = value;
      form.querySelector('[data-photo-preview]').innerHTML = avatar(value);
      if (form.elements.removeAvatar) form.elements.removeAvatar.checked = false;
      form.elements.avatarData.dispatchEvent(new Event('input',{bubbles:true}));
      close(true);
      toast('Foto preparada. Salve o perfil para concluir.');
    });
    modal.addEventListener(
      'close',
      () => {
        modal.removeEventListener('cancel', dismiss);
        modal.removeEventListener('click', dismiss, true);
        sequence++;
        bitmap?.close();
        bitmap = null;
      },
      { once: true },
    );
  });
}
