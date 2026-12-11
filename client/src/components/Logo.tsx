/**
 * Totes4Hire logo: a tote box riding a Nevada highway toward the mountains at sunset.
 * The mark works alone (favicon, app icon) and with the wordmark beside it.
 */
export function LogoMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="t4h-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e3a8a" />
          <stop offset="0.55" stopColor="#f97316" />
          <stop offset="1" stopColor="#fbbf24" />
        </linearGradient>
        <clipPath id="t4h-clip">
          <rect width="64" height="64" rx="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#t4h-clip)">
        <rect width="64" height="64" fill="url(#t4h-sky)" />
        <circle cx="53" cy="22" r="6" fill="#fde68a" opacity="0.95" />
        <path d="M0 38 L12 28 L20 33 L30 22 L42 34 L50 29 L64 37 L64 64 L0 64 Z" fill="#334155" />
        <path d="M0 44 L64 44 L64 64 L0 64 Z" fill="#1f2937" />
        <path d="M27 44 L37 44 L52 64 L12 64 Z" fill="#4b5563" />
        <path d="M31.4 46 L32.6 46 L33.2 50 L30.8 50 Z M30.4 53 L33.6 53 L34.4 58 L29.6 58 Z" fill="#facc15" />
        {/* Tote box */}
        <g transform="translate(18 9)">
          <path d="M2 10 L26 10 L23.5 30 L4.5 30 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
          <path d="M9 10 C9 3 19 3 19 10" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
          <text x="14" y="25" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="12" fill="#f97316">4</text>
        </g>
      </g>
    </svg>
  );
}

export function Logo({ size = 40, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      {showText && (
        <span className="font-extrabold text-lg tracking-tight leading-none">
          Totes<span className="text-orange-500">4</span>Hire
        </span>
      )}
    </span>
  );
}
