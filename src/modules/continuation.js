import { arrangeCards, refreshIcons } from '../ui.js';
const endText = 'Isso é tudo por enquanto.';
export function tail(page, pages) {
  return (
    '<div class="feed-end" data-cs="skip" data-next="' +
    (page < pages ? page + 1 : 0) +
    '" role="status">' +
    (page < pages ? '<button class="chip" type="button">Mostrar mais</button>' : endText) +
    '</div>'
  );
}
let stop;
export function observeTail(root, load) {
  stop?.();
  const end = root.querySelector('.feed-end'),
    grid = end?.parentElement.querySelector('.masonry');
  if (!grid || !end || !+end.dataset.next) return;
  const button = end.querySelector('button');
  let busy = false,
    closed = false;
  const observer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) void append();
          },
          { rootMargin: '0px 0px 480px' },
        )
      : null;
  stop = () => {
    closed = true;
    observer?.disconnect();
  };
  async function append() {
    if (closed || busy || !end.isConnected) return;
    const next = Number(end.dataset.next);
    busy = true;
    observer?.unobserve(end);
    button.disabled = true;
    button.textContent = 'Carregando…';
    try {
      const result = await load(next);
      if (closed || !end.isConnected) return;
      const batch = document.createElement('template');
      batch.innerHTML = result.html;
      const seen = new Set(Array.from(grid.children, (el) => el.dataset.record).filter(Boolean));
      for (const el of [...batch.content.children]) if (seen.has(el.dataset.record)) el.remove();
      const nodes = [...batch.content.children];
      grid.append(batch.content);
      const count = end.parentElement.querySelector('.catalog-count');
      if (count)
        count.textContent =
          grid.children.length.toLocaleString('pt-BR') +
          ' de ' +
          result.total.toLocaleString('pt-BR') +
          ' resultados';
      refreshIcons();
      arrangeCards();
      (await import('./narrator.js')).syncSpeed();
      if (nodes.length && result.onAdd) result.onAdd(nodes);
      if (next >= result.pages || !nodes.length) {
        end.textContent = endText;
        end.dataset.next = '0';
        stop();
        return;
      }
      end.dataset.next = String(next + 1);
      button.textContent = 'Mostrar mais';
      observer?.observe(end);
    } catch {
      button.textContent = 'Falha ao carregar. Tentar novamente';
    } finally {
      busy = false;
      button.disabled = false;
    }
  }
  button.onclick = append;
  observer?.observe(end);
}
