export function Schematic() {
  return (
    <svg
      className="mx-auto h-full max-h-150 w-full"
      viewBox="0 0 310 432"
      role="img"
      aria-label="Illustrative vertical well with casing shoes at 320, 1,450 and 2,850 feet and a bit at 3,620 feet"
    >
      <defs>
        <pattern id="cement" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5 5 0" stroke="#94a3b8" strokeWidth="1.5" />
        </pattern>
        <pattern id="ground" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 7 6 1" stroke="#cbd5e1" />
        </pattern>
      </defs>
      <g fill="none" stroke="#475569" strokeWidth="2" strokeLinejoin="round">
        <path d="M100 58 112 9H124L136 58ZM108 24H128M104 41H132M109 9H127M118 10V60" />
        <path d="M111 10 128 24 104 41 136 58M124 10 108 24 132 41 100 58" strokeWidth="1.2" />
        <path fill="#64748b" d="M87 58H149V63H87ZM92 63H100V72H92ZM136 63H144V72H136Z" />
      </g>
      <path d="M17 72H293V82H17Z" fill="url(#ground)" />
      <path d="M17 72H293" stroke="#64748b" strokeWidth="1.5" />
      <path
        fill="#eaf1fd"
        d="M75 73H161V120H150V218H141V326H134V398Q118 411 102 398V326H95V218H86V120H75Z"
      />
      <path
        d="M102 323q-4 9 0 18t0 18 0 18 0 18q16 17 32 0-4-9 0-18t0-18 0-18 0-18"
        fill="none"
        stroke="#64748b"
        strokeWidth="1.6"
      />
      {[
        { x: 74, y: 119 },
        { x: 85, y: 216 },
        { x: 95, y: 323 },
      ].map(({ x, y }) => (
        <g key={x}>
          {[false, true].map((right) => (
            <g key={String(right)} transform={right ? "translate(236 0) scale(-1 1)" : undefined}>
              <rect x={x} y="73" width="7" height={y - 73} fill="url(#cement)" stroke="#94a3b8" />
              <path d={`M${x + 7} 73V${y}`} stroke="#334155" strokeWidth="3" />
              <path d={`M${x + 9} ${y}h-13l13-10Z`} fill="#334155" />
            </g>
          ))}
        </g>
      ))}
      <path d="M118 70V385" stroke="#1455b8" strokeWidth="7" />
      <path d="M117 70V385" stroke="#81aff1" strokeWidth="2" />
      {[90, 140, 190, 240, 290, 340].map((y) => (
        <rect key={y} x="113" y={y} width="10" height="7" rx="1" fill="#14458f" />
      ))}
      <path d="M111 361H125V382H111Z" fill="#254c80" />
      <path d="M108 382H128V391L123 396 118 393 113 396 108 391Z" fill="#1455b8" />
      <g fontSize="12" fill="#475569">
        {(
          [
            [119, "20″ casing", "320 ft"],
            [216, "13⅜″ casing", "1,450 ft"],
            [323, "9⅝″ casing", "2,850 ft"],
            [393, "Bit depth", "3,620 ft"],
          ] as const
        ).map(([y, name, depth], index) => (
          <g key={name} transform={`translate(0 ${y})`}>
            <path d={`M${166 - index * 10} 0H204`} stroke="#94a3b8" strokeDasharray="3 3" />
            <circle cx={166 - index * 10} r="2" fill="#64748b" />
            <text x="211" y="-4">
              {name}
            </text>
            <text x="211" y="13" fill="#0f172a" fontWeight="600">
              {depth}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}
