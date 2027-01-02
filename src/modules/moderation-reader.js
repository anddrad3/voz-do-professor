import { h, toast } from '../ui.js';
import './moderation-reader.css';

const time = (value) =>
  h(new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }));
const submissionDate = row => row.anonymous_month
  ? 'Registro anônimo · ' + h(row.anonymous_month.split('-').reverse().join('/'))
  : time(row.created_at);
const labels = {
  pending: 'Em análise',
  approved: 'Aprovados',
  rejected: 'Recusados',
  withdrawn: 'Retirados',
};
const risk =
  /[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\s.()/-]*){8,15}|@[\w.]+|\b(?:escola|colégio|diretor[a]?|professor[a]?|alun[oa]|rua|avenida|EMEF|EMEI|EE)\s+(?:[\p{L}'-]+(?:[ \t]+|$)){0,3}[\p{L}'-]+/giu;

export function highlight(text) {
  let at = 0,
    out = '';
  for (const m of text.matchAll(risk)) {
    out += h(text.slice(at, m.index)) + '<mark>' + h(m[0]) + '</mark>';
    at = m.index + m[0].length;
  }
  return out + h(text.slice(at));
}

export function inboxView(rows, status) {
  const show = rows.slice(0, 50);
  const filters = Object.entries(labels)
    .map(
      ([k, label]) =>
        `<button type="button" data-op="status" data-value="${k}" aria-pressed="${status === k}">${label}</button>`,
    )
    .join('');
  return `<h2>Caixa de relatos</h2>
    <nav class="review-filter" aria-label="Etapas de moderação">${filters}</nav>
    ${
      !show.length
        ? '<p class="muted">Nenhum envio nesta etapa.</p>'
        : `<div class="review-layout"><div class="review-list" aria-label="Fila de relatos">${show
            .map(
              (r, i) =>
                `<button type="button" data-read="${h(r.id)}" aria-pressed="false"><small>${submissionDate(r)}</small><strong>Relato · ${h(r.id.slice(0, 8))}</strong>
      <span>${labels[status]} · ${i + 1} de ${show.length}</span></button>`,
            )
            .join('')}</div>
    <section class="review-reader" tabindex="-1" aria-label="Leitura do relato" aria-live="polite" data-reader>
      <h3>Selecione um relato</h3><p class="muted">Abra um envio da fila para conferir os detalhes. A leitura de um relato em análise fica registrada.</p>
    </section></div>`
    }`;
}

function pendingView(s) {
  const headline = highlight(s.title),
    body = highlight(s.body);
  const who = [s.anonymous ? 'Anônimo' : s.author, s.city, s.state].filter(Boolean).join(' · ');
  return `<small>${h(who)}</small><h3>${headline}</h3>
    <div class="community-text">${body}</div>
    <div class="review-topics">${s.categories.map((c) => `<span>${h(c)}</span>`).join('') || 'Sem tema informado'}</div>
    <p class="review-note">${(headline + body).includes('<mark>') ? 'Os trechos em amarelo podem identificar alguém. ' : ''}Confira todo o texto, inclusive os trechos sem destaque.</p>
    <fieldset><legend>Antes de publicar</legend>
      <label><input type="checkbox" name="privacyChecked">O relato não identifica alunos, colegas ou escolas.</label>
      <label><input type="checkbox" name="topicsChecked">Os temas combinam com o texto.</label>
    </fieldset>
    <div class="form-actions"><button class="button small" type="button" data-decision="reject">Não aprovar</button>
      <button class="button primary" type="button" data-decision="approve" disabled>Aprovar e publicar</button></div>
    <div role="status" data-undo></div>`;
}

export function mountReader(root, rows, request, render, alive) {
  const reader = root.querySelector('[data-reader]');
  if (!reader) return;
  let active,
    seq = 0,
    timer = null,
    sending = false;
  const buttons = [...root.querySelectorAll('[data-read]')];
  for (const b of buttons)
    b.onclick = async () => {
      if (timer || sending) return;
      const row = rows.find((r) => r.id === b.dataset.read);
      if (!row) return;
      const current = ++seq;
      active = null;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
      reader.textContent = 'Abrindo relato…';
      try {
        if (row.status === 'pending') {
          const { story } = await request('/community/submissions/' + row.id);
          if (!alive() || current !== seq) return;
          reader.innerHTML = pendingView(story);
          active = row.id;
        } else {
          reader.innerHTML = `<small>${submissionDate(row)}</small><h3>${labels[row.status]}</h3>
          <p>${h(row.note || (row.status === 'approved' && !row.record_id ? 'A aprovação ficou registrada, mas o relato não está disponível no portal.' : 'O texto privado foi descartado ao concluir esta etapa.'))}</p>
          ${row.status === 'approved' && row.record_id ? '<a class="button" href="' + new URL(import.meta.env.BASE_URL, location.origin).pathname + '#/detalhe/' + encodeURIComponent(row.record_id) + '" target="_blank" rel="noopener">Ver publicação</a>' : ''}`;
        }
        reader.focus({ preventScroll: true });
        if (matchMedia('(max-width: 800px)').matches) reader.scrollIntoView({ block: 'start' });
      } catch (e) {
        if (alive() && current === seq) reader.textContent = e.message;
      }
    };
  const checks = () => [...reader.querySelectorAll('input[type=checkbox]')];
  const ready = () => checks().length === 2 && checks().every((c) => c.checked);
  function lock(value) {
    for (const b of root.querySelectorAll(
      '[data-read], [data-op], [data-decision], [data-reader] input',
    )) {
      if (value) {
        if (!b.disabled) {
          b.disabled = true;
          b.dataset.waiting = '';
        }
      } else if (b.hasAttribute('data-waiting')) {
        b.disabled = false;
        delete b.dataset.waiting;
      }
    }
  }
  reader.onchange = () => {
    if (active) reader.querySelector('[data-decision=approve]').disabled = !ready();
  };
  reader.onclick = (event) => {
    const action = event.target.closest('[data-decision]')?.dataset.decision;
    if (!action || !active || timer || sending || !alive()) return;
    const data = { action };
    if (action === 'approve') {
      if (!ready()) return;
      Object.assign(data, { privacyChecked: true, topicsChecked: true });
    } else {
      const note = prompt('Motivo opcional para o autor. Evite dados pessoais.');
      if (note === null) return;
      data.note = note.slice(0, 500);
    }
    const id = active;
    lock(true);
    const undo = reader.querySelector('[data-undo]');
    undo.innerHTML = `<span>${action === 'approve' ? 'Publicação' : 'Recusa'} em 8 segundos. Sair desta tela antes disso cancela a decisão.</span><button type="button" class="button small">Desfazer</button>`;
    const cancel = undo.querySelector('button');
    cancel.focus();
    cancel.onclick = () => {
      clearTimeout(timer);
      timer = null;
      lock(false);
      undo.textContent = 'Decisão cancelada. O relato continua na fila.';
    };
    timer = setTimeout(async () => {
      timer = null;
      if (!alive() || active !== id || !reader.isConnected) return;
      sending = true;
      undo.textContent = 'Salvando decisão…';
      try {
        await request('/community/submissions/' + id + '/review', data);
        active = null;
        reader.textContent = action === 'approve' ? 'Relato publicado.' : 'Relato recusado.';
        if (alive()) await render();
      } catch (e) {
        if (alive()) {
          undo.textContent = 'Confira a fila antes de tentar novamente.';
          toast(e.message);
        }
      } finally {
        sending = false;
        lock(false);
      }
    }, 8000);
  };
}
