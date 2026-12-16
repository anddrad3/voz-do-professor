export function assessPassword(value) {
  const checks = [
    ['8 caracteres', Array.from(value).length >= 8],
    ['minúscula', /\p{Ll}/u.test(value)],
    ['maiúscula', /\p{Lu}/u.test(value)],
    ['número', /\d/.test(value)],
    ['símbolo', /[\p{P}\p{S}]/u.test(value)],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const valid = !missing.length && value.length <= 128;
  const strong =
    valid &&
    Array.from(value).length >= 12 &&
    new Set(value).size >= 8 &&
    !/senha|password|123456|qwerty/i.test(value);
  return { valid, missing, level: strong ? 2 : valid ? 1 : 0 };
}
function pick(n) {
  const a = new Uint32Array(1);
  do {
    crypto.getRandomValues(a);
  } while (a[0] >= Math.floor(2 ** 32 / n) * n);
  return a[0] % n;
}
export function suggestPassword() {
  const groups = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%*-_+?'];
  const all = groups.join('');
  const chars = groups.map((g) => g[pick(g.length)]);
  while (chars.length < 18) chars.push(all[pick(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
