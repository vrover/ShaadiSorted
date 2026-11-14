import { useId } from "react";

/** Stitch horizontal logo, with its original paths and locally hosted app fonts. */
export function HorizontalLogo({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 96" width="420" height="96" className={className} role="img" aria-label="ShaadiSorted" focusable="false">
      <defs>
        {/* Warm brass metallic gradient */}
        <linearGradient id={`${id}-brass`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C5A46D"/>
          <stop offset="35%" stopColor="#E2CA9E"/>
          <stop offset="70%" stopColor="#AA8554"/>
          <stop offset="100%" stopColor="#8F6A3B"/>
        </linearGradient>

        {/* Deep Aubergine gradient */}
        <linearGradient id={`${id}-aubergine`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6B435D"/>
          <stop offset="60%" stopColor="#56354A"/>
          <stop offset="100%" stopColor="#3D2034"/>
        </linearGradient>

        {/* Subtle drop shadow for mark */}
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#56354A" floodOpacity="0.08"/>
        </filter>
      </defs>

      <g transform="translate(6, 4)" filter={`url(#${id}-shadow)`}>
        {/* Compact Mandap / Jharokha Arch Silhouette Badge */}
        <path d="M 44 6
                 C 52 18, 70 24, 76 38
                 C 82 52, 78 66, 78 72
                 C 78 82, 62 86, 44 86
                 C 26 86, 10 82, 10 72
                 C 10 66, 6 52, 12 38
                 C 18 24, 36 18, 44 6 Z"
              fill="#FAF5EE"
              stroke="#E2D4C3"
              strokeWidth="1.2"/>

        {/* Subtle inner hairline arch */}
        <path d="M 44 14
                 C 50 24, 64 28, 68 39
                 C 72 50, 68 62, 68 67
                 C 68 76, 56 78, 44 78
                 C 32 78, 20 76, 20 67
                 C 20 62, 16 50, 20 39
                 C 24 28, 38 24, 44 14 Z"
              fill="none"
              stroke={`url(#${id}-brass)`}
              strokeWidth="1"
              opacity="0.5"/>

        {/* Top Finial Accent (Kalash pip) */}
        <circle cx="44" cy="5" r="2.5" fill={`url(#${id}-brass)`}/>

        {/* Intertwined Dual 'S' Monogram */}
        {/* Aubergine Primary Ribbon */}
        <path d="M 52 32
                 C 48 26, 36 26, 32 34
                 C 29 40, 33 46, 44 50
                 C 54 54, 58 60, 55 68
                 C 51 77, 37 77, 32 71"
              fill="none"
              stroke={`url(#${id}-aubergine)`}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"/>

        {/* Brass Interlocking Partner Ribbon */}
        <path d="M 33 36
                 C 38 29, 50 30, 53 37
                 C 55 43, 50 49, 44 51
                 C 36 54, 32 60, 35 68
                 C 39 75, 50 74, 55 69"
              fill="none"
              stroke={`url(#${id}-brass)`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="38 4 15 4"/>

        {/* Center Union Accent Diamond */}
        <polygon points="44,48 46.5,51 44,54 41.5,51" fill={`url(#${id}-brass)`}/>
      </g>

      {/* Side-by-Side Typographic Wordmark & Tagline */}
      <g transform="translate(102, 0)">
        {/* Primary Brand Wordmark: Bold, High Contrast, Prominent */}
        <text x="0" y="55"
              fontFamily="var(--font-display)"
              fontSize="44"
              fontWeight="700"
              letterSpacing="-0.5"
              fill="#56354A">Shaadi<tspan fill="#AA8554" fontWeight="500">Sorted</tspan></text>

        {/* Refined Subtitle Tagline, perfectly proportioned for navbar / header lockup */}
        <text x="2" y="74"
              fontFamily="var(--font-jakarta), Arial, sans-serif"
              fontSize="10"
              fontWeight="600"
              letterSpacing="2.8"
              fill="#82737B">Every Celebration · Beautifully Sorted</text>
      </g>
    </svg>
  );
}
