export const PALETTES = {
  portalLight: ['#a51f36', '#824153', '#555d70'],
  portalDark: ['#f08091', '#dca5ad', '#acb9cd'],
  default: ['#e85b6a', '#718bed', '#36ad96'],
  neon: ['#ed4bff', '#21dbe0', '#b2e82c'],
  pastel: ['#cf9ec4', '#9bbfe9', '#a5d8b0'],
  sunset: ['#f37763', '#d96a99', '#e6ab4c'],
  ocean: ['#358dc7', '#3dbbb0', '#786bd4'],
  forest: ['#5da379', '#a3ad54', '#49958d'],
  candy: ['#ed73ab', '#a384ed', '#efaa54'],
  ink: ['#394359', '#596575', '#8591a4'],
};
export const SWARM_DEFAULTS = {
  cursors: 3,
  conceal: true,
  agents: [],
  names: ['Paulo Freire', 'Dermeval Saviani', 'Anísio Teixeira'],
  palette: 'default',
  colors: [],
  startPosition: 'corners',
  root: null,
  targets:
    '.card,.section-title,h1,h2,h3,h4,h5,h6,p,li,img,video,picture,button,input,select,textarea,.tag,small,[data-cs]',
  ignore:
    'script,style,noscript,iframe,dialog,nav,.mobile-navigation,.admin-mobile-nav,[aria-live]:not(#school-results),[data-view-count],input[type=password],[data-cs-ignore],[data-cs="skip"],.record-reveal-info,.leaflet-container,.ig-screen',
  mode: 'scroll',
  preset: 'multiplayer',
  frames: true,
  deconstruct: false,
  exitAfterBuild: 'nearest',
  idle: 'hide',
  spawn: true,
  speed: 1,
  adaptiveSpeed: true,
  maxSpeed: 4,
  trigger: 0.88,
  typeDuration: 1600,
  copyPaste: 0,
  relocation: 0,
  humanTyping: false,
  respectReducedMotion: true,
  hud: true,
  hudPosition: 'bottom-left',
  labels: {},
  labelSize: 'S',
  marquee: true,
  guides: false,
  sparks: true,
  caret: true,
  zIndex: 2147483000,
};
export function labelColor(hex) {
  const value = hex.replace('#', '');
  if (!/^[a-f0-9]{6}$/i.test(value)) return '#111111';
  const rgb = [0, 2, 4].map((i) => {
    const n = parseInt(value.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return (l + 0.05) / 0.055605 >= 1.05 / (l + 0.05) ? '#111111' : '#ffffff';
}
export function paletteColors(palette, custom = []) {
  if (palette === 'mono' && custom.length && /^#[a-f0-9]{6}$/i.test(custom[0])) {
    const base = custom[0];
    return [
      base,
      ...[0.25, 0.5].map(
        (f) =>
          '#' +
          [1, 3, 5]
            .map((i) =>
              Math.round(parseInt(base.slice(i, i + 2), 16) * (1 - f) + 255 * f)
                .toString(16)
                .padStart(2, '0'),
            )
            .join(''),
      ),
    ];
  }
  if (custom.length) return custom.filter((c) => /^#[a-f0-9]{6}$/i.test(c)).slice(0, 12);
  if (palette === 'mono') return ['#b82c36', '#cb5961', '#94353d'];
  return PALETTES[palette] || PALETTES.default;
}
export function constructionType(el) {
  const forced = el.getAttribute('data-cs');
  if (['frame', 'pop', 'type', 'words', 'media'].includes(forced)) return forced;
  if (forced === 'none' || forced === 'skip') return null;
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return 'type';
  if (['p', 'li'].includes(tag)) return 'words';
  if (['img', 'video', 'picture', 'svg'].includes(tag)) return 'media';
  if (
    ['button', 'input', 'select', 'textarea', 'small'].includes(tag) ||
    el.classList.contains('tag')
  )
    return 'pop';
  return 'frame';
}
export const compatibleRole = (type) =>
  ['type', 'words'].includes(type) ? 'type' : type === 'media' ? 'media' : 'layout';
export function normalizeOptions(input = {}) {
  const o = { ...SWARM_DEFAULTS, ...input };
  o.mode = ['scroll', 'first-screen', 'whole-page'].includes(o.mode) ? o.mode : 'scroll';
  o.cursors = Math.max(1, Math.min(12, Math.floor(Number(o.cursors) || 3)));
  if (o.preset === 'solo') o.cursors = 1;
  o.speed = Math.max(0.25, Math.min(4, Number(o.speed) || 1));
  o.maxSpeed = Math.max(o.speed, Math.min(4, Number(o.maxSpeed) || 4));
  o.trigger = Math.max(0.2, Math.min(1, Number(o.trigger) || 0.88));
  o.typeDuration = Math.max(200, Math.min(1600, Number(o.typeDuration) || 1600));
  return o;
}
