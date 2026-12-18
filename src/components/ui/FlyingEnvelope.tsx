/** A tiny winged envelope mascot. */
export function FlyingEnvelope({ size = 96, sad = false }: { size?: number; sad?: boolean }) {
  return (
    <div style={{ width: size, height: size * 0.8, animation: sad ? undefined : "fly-path 2.6s ease-in-out infinite" }}>
      <svg viewBox="0 0 120 96" width={size} height={size * 0.8} aria-hidden>
        <g style={{ transformOrigin: "30px 40px", animation: sad ? undefined : "flap-wings 0.35s ease-in-out infinite" }}>
          <path d="M30 40 C8 20 2 34 6 44 C10 52 22 50 30 46 Z" fill="#fff" stroke="#3a2c27" strokeWidth="3" strokeLinejoin="round" />
        </g>
        <g style={{ transformOrigin: "90px 40px", animation: sad ? undefined : "flap-wings 0.35s ease-in-out infinite reverse" }}>
          <path d="M90 40 C112 20 118 34 114 44 C110 52 98 50 90 46 Z" fill="#fff" stroke="#3a2c27" strokeWidth="3" strokeLinejoin="round" />
        </g>
        <rect x="24" y="28" width="72" height="50" rx="7" fill="#ffd166" stroke="#3a2c27" strokeWidth="3" />
        <path d="M26 32 L60 58 L94 32" fill="none" stroke="#3a2c27" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <rect x="76" y="34" width="12" height="14" rx="2" fill="#ff6b5b" stroke="#3a2c27" strokeWidth="2" />
        {sad ? (
          <>
            <circle cx="48" cy="64" r="2.6" fill="#3a2c27" />
            <circle cx="72" cy="64" r="2.6" fill="#3a2c27" />
            <path d="M53 73 Q60 68 67 73" fill="none" stroke="#3a2c27" strokeWidth="2.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="48" cy="64" r="2.6" fill="#3a2c27" />
            <circle cx="72" cy="64" r="2.6" fill="#3a2c27" />
            <path d="M54 69 Q60 74 66 69" fill="none" stroke="#3a2c27" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="43" cy="69" r="3" fill="#ff9fc8" opacity="0.8" />
            <circle cx="77" cy="69" r="3" fill="#ff9fc8" opacity="0.8" />
          </>
        )}
      </svg>
    </div>
  );
}
