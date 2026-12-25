import { useId } from 'react'

/**
 * The room code as a real rubber stamp: a double frame, a small line on top and the code, inked in
 * red with worn edges and the odd spot the ink missed. The wear is an SVG filter with fixed seeds, so
 * the same stamp looks the same every time.
 */
export function CodeStamp({ code, label }: { code: string; label: string }) {
  const filter = `ink-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg
      className="code-stamp"
      viewBox="0 0 640 330"
      role="img"
      aria-label={`${label}: ${code.split('').join(' ')}`}
    >
      <defs>
        <filter id={filter} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="3"
            result="warp"
          />
          <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" result="edges" />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="8"
            result="grain"
          />
          <feColorMatrix
            in="grain"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.55"
            result="speckle"
          />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.02"
            numOctaves="2"
            seed="11"
            result="blot"
          />
          <feColorMatrix
            in="blot"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 2.1"
            result="fade"
          />
          <feComposite in="speckle" in2="fade" operator="arithmetic" k1="1" result="ink" />
          <feComposite in="edges" in2="ink" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${filter})`} transform="rotate(-3 320 165)" aria-hidden="true">
        <rect className="code-stamp__frame" x="14" y="14" width="612" height="302" rx="18" />
        <rect className="code-stamp__inner" x="34" y="34" width="572" height="262" rx="10" />
        <text className="code-stamp__label" x="320" y="86" textAnchor="middle">
          ★ {label} ★
        </text>
        <text className="code-stamp__code" x="320" y="240" textAnchor="middle">
          {code}
        </text>
        <line className="code-stamp__inner" x1="70" y1="272" x2="570" y2="272" />
      </g>
    </svg>
  )
}
