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

        {/* CAP Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 24px',
            background: 'rgba(223, 167, 92, 0.15)',
            borderRadius: '8px',
            border: '1px solid rgba(223, 167, 92, 0.3)',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: '18px',
              fontWeight: 600,
              color: '#DFA75C',
            }}
          >
            CAP
          </div>
          <div
            style={{
              display: 'flex',
              width: '1px',
              height: '20px',
              background: 'rgba(223, 167, 92, 0.5)',
            }}
          />
          <div
            style={{
              display: 'flex',
              fontSize: '16px',
              color: 'rgba(255, 255, 255, 0.8)',
            }}
          >
            Agents Welcome
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
