/**
 * 연필 선 필터: 레이아웃에 한 번만 둔다. .sketch-line·.sketch-rule 같은 장식 선에만 쓰고 글자에는 쓰지 않는다.
 * feTurbulence 로 만든 잡음만큼 선을 2~3px 흔든다.
 */
export function PencilFilters() {
  return (
    <svg aria-hidden width="0" height="0" focusable="false" className="pointer-events-none absolute h-0 w-0 overflow-hidden">
      <defs>
        <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="pencil-2" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="1" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="G" yChannelSelector="R" />
        </filter>
      </defs>
    </svg>
  );
}
