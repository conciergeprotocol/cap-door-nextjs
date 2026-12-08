import { ImageResponse } from 'next/og'

export const runtime = 'edge'

export const alt = 'Harbor Goods - A store with a CAP door'
export const size = {
  width: 1200,
  height: 630,
}

export const contentType = 'image/png'

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #182746 0%, #0f1a2e 100%)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Harbor Goods Mark */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '32px',
          }}
        >
          <svg
            width="120"
            height="120"
            viewBox="0 0 32 32"
            fill="none"
          >
            <circle
              cx="16"
              cy="16"
              r="13"
              stroke="white"
              strokeWidth="2"
              fill="none"
            />
            <circle cx="16" cy="16" r="4" fill="#DFA75C" />
          </svg>
        </div>

        {/* Title */}
        <div
          style={{
            display: 'flex',
            fontSize: '72px',
            fontWeight: 700,
            color: 'white',
            marginBottom: '16px',
            letterSpacing: '-2px',
          }}
        >
          Harbor Goods
        </div>

        {/* Subtitle */}
        <div
          style={{
            display: 'flex',
            fontSize: '32px',
            fontWeight: 400,
            color: '#DFA75C',
            marginBottom: '48px',
          }}
        >
          A store with a CAP door
        </div>

        {/* Tagline */}
        <div
          style={{
            display: 'flex',
            fontSize: '24px',
            fontWeight: 400,
            color: 'rgba(255, 255, 255, 0.7)',
            marginBottom: '48px',
          }}
        >
          AI agents ask. The store answers.
        </div>

        {/* Official CAP Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderRadius: '4px',
            overflow: 'hidden',
          }}
        >
          <svg
            width="156"
            height="22"
            viewBox="0 0 156 22"
          >
            <defs>
              <clipPath id="r">
                <rect width="156" height="22" rx="4" />
              </clipPath>
            </defs>
            <g clipPath="url(#r)">
              <rect width="44" height="22" fill="#1c1c1e" />
              <rect x="44" width="112" height="22" fill="#0b0b0c" />
              <path d="M44.5 0v22" stroke="#ffffff" strokeOpacity="0.2" />
            </g>
            <rect
              x="0.5"
              y="0.5"
              width="155"
              height="21"
              rx="3.5"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.2"
            />
            <text
              x="22"
              y="15"
              fill="#dfa75c"
              fontFamily="Verdana,DejaVu Sans,Geneva,sans-serif"
              fontSize="11"
              fontWeight="bold"
              textAnchor="middle"
            >
              CAP
            </text>
            <text
              x="100"
              y="15"
              fill="#d1d5db"
              fontFamily="Verdana,DejaVu Sans,Geneva,sans-serif"
              fontSize="11"
              fontWeight="bold"
              textAnchor="middle"
            >
              Agents welcome
            </text>
          </svg>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
