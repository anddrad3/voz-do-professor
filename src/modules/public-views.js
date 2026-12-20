// O limite é apenas de apresentação. A contagem original permanece no servidor.
export function publicViewLabel(views) {
  const count = Number(views);
  return Number.isSafeInteger(count) && count >= 10
    ? count.toLocaleString('pt-BR') + ' visualizações'
    : '';
}
