const states = new Set(['idle', 'thinking', 'searching', 'reading', 'found', 'difficulty']);
// Original vector character. No remote asset, bitmap generator or runtime dependency.
export function agentMascot(state = 'idle') {
  const safe = states.has(state) ? state : 'idle';
  return `<span class="agent-mascot" data-state="${safe}" aria-hidden="true"><svg viewBox="0 0 120 120" focusable="false">
    <ellipse class="agent-shadow" cx="60" cy="111" rx="29" ry="4" fill="currentColor" opacity=".12"/>
    <g class="agent-head">
      <path d="M23 61Q17 90 38 101Q60 114 82 101Q105 89 97 59Z" fill="#d7a478"/>
      <ellipse cx="60" cy="64" rx="38" ry="37" fill="#edc49b"/>
      <path d="M23 65Q12 34 29 22Q32 8 52 16Q67 3 81 17Q103 18 103 42L96 65L89 41Q62 48 43 36Q35 42 29 64Z" fill="#302322"/>
      <path d="M31 28Q52 10 77 24Q65 22 53 30Q42 35 31 28Z" fill="#59403a"/>
      <path d="M35 51L49 49M71 49L85 51" stroke="#302322" stroke-width="4" stroke-linecap="round"/>
      <g class="agent-eyes" fill="#292229"><ellipse cx="43" cy="61" rx="3" ry="4"/><ellipse cx="77" cy="61" rx="3" ry="4"/></g>
      <g fill="none" stroke="#a77b29" stroke-width="2.5"><rect x="27" y="53" width="28" height="20" rx="5"/><rect x="65" y="53" width="28" height="20" rx="5"/><path d="M55 59Q60 56 65 59M21 55L27 57M93 57L99 55"/></g>
      <path d="M58 65L55 74Q60 78 65 74" fill="none" stroke="#bf8968" stroke-width="2" stroke-linecap="round"/>
      <path d="M29 84Q31 105 60 108Q89 105 91 84L83 94Q60 105 37 94Z" fill="#4b3530"/>
      <path d="M60 78C48 70 33 77 30 92C43 88 48 92 60 84C72 92 77 88 90 92C87 77 72 70 60 78Z" fill="#251c1d"/>
      <path class="agent-smile" d="M51 94Q60 99 69 94" fill="none" stroke="#784b3d" stroke-width="2" stroke-linecap="round"/>
    </g></svg></span>`;
}
