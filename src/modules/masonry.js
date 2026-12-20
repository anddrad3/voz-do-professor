// Layout dimensions deliberately exclude animated transforms on cards or ancestors.
export const rowSpan = (height, row, gap) => Math.max(1, Math.ceil((height + gap) / (row + gap)));
let observer,
  scheduled = 0;
export function arrangeCards() {
  observer?.disconnect();
  cancelAnimationFrame(scheduled);
  // As linhas de notícias usam a maior altura da fileira via CSS Grid.
  const grids = [...document.querySelectorAll('main[data-view="grid"] .masonry')].filter(
    (grid) => !grid.querySelector(':scope > .news-card'),
  );
  if (!grids.length) return;
  const layout = () => {
    scheduled = 0;
    const measurements = grids
      .filter((g) => g.isConnected)
      .map((grid) => {
        const css = getComputedStyle(grid);
        const single = css.gridTemplateColumns.split(' ').length === 1;
        const gap = parseFloat(css.rowGap) || 0;
        return {
          grid,
          single,
          items: [...grid.children].map((el) => ({ el, span: rowSpan(el.offsetHeight, 8, gap) })),
        };
      });
    for (const { grid, single, items } of measurements) {
      if (single) delete grid.dataset.arranged;
      else grid.dataset.arranged = 'true';
      for (const { el, span } of items) {
        if (single) el.style.removeProperty('grid-row-end');
        else el.style.gridRowEnd = `span ${span}`;
      }
    }
  };
  const schedule = () => {
    if (!scheduled) scheduled = requestAnimationFrame(layout);
  };
  observer = new ResizeObserver(schedule);
  for (const grid of grids) {
    observer.observe(grid);
    for (const item of grid.children) observer.observe(item);
  }
  layout();
}
