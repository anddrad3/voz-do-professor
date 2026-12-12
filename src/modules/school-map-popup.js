import { h } from '../ui.js';

const paths = {
  school: '<path d="m3 10 9-6 9 6v10H3zM9 20v-6h6v6M12 7v3M6 12h1m10 0h1"/>',
  address:
    '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  phone:
    '<path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2Z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
};
const symbol = (name) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const row = (name, label, value) =>
  `<div class="school-contact-row"><dt>${symbol(name)}<span>${label}</span></dt><dd>${value}</dd></div>`;

export function schoolPopupHTML(item) {
  const phones =
    item.phones
      .map((phone) => {
        const digits = phone.replace(/\D/g, '');
        return digits.length >= 8 && digits.length <= 13
          ? `<a href="tel:${digits}">${h(phone)}</a>`
          : h(phone);
      })
      .join('<br>') || 'Não informado';
  const email = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(item.email)
    ? `<a href="mailto:${h(encodeURIComponent(item.email))}">${h(item.email)}</a>`
    : 'Não informado';
  return `<article class="school-map-detail">
    <div class="school-popup-heading"><span class="school-popup-icon">${symbol('school')}</span><span>Radar de escolas</span></div>
    <h3>${h(item.name)}</h3>
    <dl>${row('address', 'Endereço', h(item.address || 'Não informado'))}${row('phone', 'Telefone', phones)}${row('email', 'E-mail', email)}</dl>
    <footer>Posição do endereço · IBGE/CNEFE 2022</footer>
  </article>`;
}
