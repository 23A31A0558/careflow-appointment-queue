// Decorative vector illustration. The building is generic.
function Tree({ x, y, s = 1, dark = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse fill="#15565d" opacity=".12" rx="36" ry="6" />
      <path
        fill={dark ? '#167a70' : '#50ad8c'}
        d="M-25 -38Q-24 -95 0 -105Q21 -102 27 -44Q29 -18 0 -18Q-26 -17 -25 -38"
      />
      <path fill="#064c51" opacity=".22" d="M0 -105Q45 -17 0 -18Z" />
      <path
        d="M0 0V-81M0 -34L17 -55M0 -52L-14 -67"
        stroke="#14565a"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  )
}
export default function Artwork() {
  return (
    <svg viewBox="0 0 610 405" aria-hidden="true" className="art">
      <defs>
        <linearGradient id="window" x2="1" y2="1">
          <stop stopColor="#23697a" />
          <stop offset="1" stopColor="#70c6bf" />
        </linearGradient>
        <linearGradient id="facade" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#e0f3ee" />
        </linearGradient>
        <linearGradient id="sky" x2="0.8" y2="1">
          <stop stopColor="#bceee3" />
          <stop offset="1" stopColor="#93d8cc" />
        </linearGradient>
      </defs>
      <path
        fill="url(#sky)"
        d="M65 323Q-9 231 110 141C217 64 212 9 370 32C552 59 603 258 528 325Z"
      />
      <circle cx="439" cy="96" r="55" fill="#ffda8a" />
      <g fill="white" opacity=".88">
        <path d="M53 143q3 -19 25 -18q17 -46 55 -7q30 -5 34 25Z" />
        <path d="M415 125q3 -18 30 -19q21 -43 49 -4q29 -4 38 23Z" />
      </g>
      <path
        d="M132 67q9 -3 17 6q5 -13 16 -14M176 49q6 -2 12 4q3 -8 10 -9M504 165q6 -3 11 3q4 -8 12 -8"
        fill="none"
        stroke="#357875"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M35 325Q15 262 82 269Q79 204 152 235L450 227Q497 187 509 259Q589 226 570 325Z"
        fill="#77c3a2"
      />
      <ellipse cx="309" cy="337" rx="280" ry="33" fill="#93cdb7" />
      <path d="M72 340L431 305L550 339L327 369Z" fill="#539e92" opacity=".5" />
      <path d="M294 305L355 307L471 378L316 395L332 362Z" fill="#fff7dd" />
      {[
        { x: 102, y: 172, w: 156, h: 145, n: 3 },
        { x: 364, y: 149, w: 102, h: 168, n: 4 },
        { x: 207, y: 80, w: 149, h: 242, n: 4 },
      ].map(({ x, y, w, h, n }, i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g transform="skewY(-6)">
            <rect width={w} height={h + w * 0.105} fill="url(#facade)" />
            <path d={`M${w} 0l54 24v${h + w * 0.105 - 18}l-54 -6Z`} fill="#a5d7d4" />
            <rect x="-5" y="-5" width={w + 10} height="9" fill="white" />
            {Array.from({ length: n }, (_, r) => (
              <g key={r} transform={`translate(0 ${(i === 2 ? 68 : 18) + r * 36})`}>
                <rect x="10" width={w - 20} height="23" fill="url(#window)" />
                {[0.24, 0.5, 0.76].map((k) => (
                  <rect key={k} x={k * w} width="4" height="24" fill="#d9f0ed" />
                ))}
                <path d={`M${w + 7} 5l38 16v22l-38 -16Z`} fill="#34798a" />
                <path d={`M${w + 24} 10v26`} stroke="#a5d7d4" strokeWidth="4" />
              </g>
            ))}
            {i === 2 && (
              <g transform="translate(74 36)">
                <path d="M-7 -21h14v14h14V7H7v14H-7V7h-14V-7h14Z" fill="#078576" />
              </g>
            )}
          </g>
        </g>
      ))}
      <path d="M205 325V265L356 255L414 273V325Z" fill="#b6e0da" />
      <rect x="230" y="265" width="110" height="58" fill="#225d6c" />
      <path d="M260 323V272H310V323M285 323V272" stroke="#90d3cf" strokeWidth="4" fill="none" />
      <path d="M190 260L355 249L414 266L365 279L190 275Z" fill="#176c73" />
      <path d="M190 260L355 249L414 266L253 274Z" fill="#fff" />
      <path d="M202 275V329M354 277V329" stroke="white" strokeWidth="11" />
      <path d="M190 327H372L383 341H178Z" fill="#ecf6ec" />
      <path d="M179 341H384M184 335H379" stroke="#91b6af" strokeWidth="4" />
      <Tree x={87} y={334} s={1.22} dark />
      <Tree x={126} y={345} s={0.8} />
      <Tree x={502} y={333} s={1.22} />
      <Tree x={537} y={342} s={0.8} dark />
      <g fill="#1b8e78">
        <path d="M43 349q-13 -34 15 -33q18 -27 35 6q41 -13 46 27Z" />
        <path d="M424 346q-5 -32 24 -26q11 -48 38 -8q31 -8 27 34Z" />
      </g>
      <g fill="#72bf8b">
        <circle cx="132" cy="335" r="14" />
        <circle cx="152" cy="339" r="10" />
        <circle cx="417" cy="337" r="10" />
      </g>
    </svg>
  )
}
