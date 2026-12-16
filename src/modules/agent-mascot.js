const states = new Set(['idle', 'thinking', 'searching', 'reading', 'found', 'difficulty']);
// Original vector character. No remote asset, bitmap generator or runtime dependency.
export function agentMascot(state = 'idle') {
  const safe = states.has(state) ? state : 'idle';
  return `<span class="agent-mascot" data-state="${safe}" aria-hidden="true"><svg viewBox="0 0 120 120" focusable="false">
    <ellipse class="agent-shadow" cx="60" cy="111" rx="29" ry="4" fill="currentColor" opacity=".12"/>
    <g class="agent-head">
      <ellipse cx="60" cy="65" rx="38.5" ry="41" fill="#f8d9bf"/>
      <path d="M29.2 89.6Q60 114 90.8 89.6A38.5 41 0 0 1 29.2 89.6Z" fill="#efbd9e" opacity=".55"/>
      <path d="M23 65Q12 34 29 22Q32 8 52 16Q67 3 81 17Q103 18 103 42L96 65L89 41Q62 48 43 36Q35 42 29 64Z" fill="#302322"/>
      <path d="M31 28Q52 10 77 24Q65 22 53 30Q42 35 31 28Z" fill="#59403a"/>
      <path d="M33 50Q41 46 49 49M71 49Q79 46 87 50" stroke="#382624" fill="none" stroke-width="3.7" stroke-linecap="round"/>
      <path d="M59 64L56 73Q60 76 64 73" fill="none" stroke="#cc9477" stroke-width="1.8" stroke-linecap="round"/>
      <g class="agent-glasses" stroke-linejoin="round" stroke-linecap="round">
        <g fill="#cdeeff" fill-opacity=".4">
          <rect x="24" y="54" width="32" height="16.5" rx="2.2"/>
          <rect x="64" y="54" width="32" height="16.5" rx="2.2"/>
        </g>
        <path d="M25 55H55M65 55H95" stroke="#fff" stroke-opacity=".88" stroke-width="1.5"/>
        <path d="M26 69.8H53Q55.7 69.8 55.7 67M66 69.8H93Q95.7 69.8 95.7 67" fill="none" stroke="#879da9" stroke-opacity=".78" stroke-width="1.25"/>
        <path d="M32 56H37L30 68H26ZM72 56H77L70 68H66Z" fill="#fff" opacity=".53"/>
        <path d="M20 56L27 59M53 61Q60 55 67 61M93 59L100 56" stroke="#687887" stroke-width="3.4" fill="none"/>
        <path d="M20 55.4L27 58.4M53 60.4Q60 54.4 67 60.4M93 58.4L100 55.4" stroke="#e2e9f0" stroke-width="1.7" fill="none"/>
        <g fill="#dce4ed" stroke="#71808d" stroke-width=".85">
          <circle cx="27" cy="59" r="1.45"/><circle cx="53" cy="61" r="1.45"/>
          <circle cx="67" cy="61" r="1.45"/><circle cx="93" cy="59" r="1.45"/>
        </g>
      </g>
      <g class="agent-eyes" fill="#292229"><ellipse cx="42" cy="62" rx="3.1" ry="4.1"/><ellipse cx="78" cy="62" rx="3.1" ry="4.1"/></g>
      <path d="M60 78C48 70 33 77 30 92C43 88 48 92 60 84C72 92 77 88 90 92C87 77 72 70 60 78Z" fill="#251c1d"/>
      <path class="agent-smile" d="M51 94Q60 99 69 94" fill="none" stroke="#784b3d" stroke-width="2" stroke-linecap="round"/>
    </g></svg></span>`;
}
